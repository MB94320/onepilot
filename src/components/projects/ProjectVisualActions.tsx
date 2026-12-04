"use client";

import { useEffect, useRef, useState, type RefObject, type ReactNode } from "react";
import {useP6ExportScope} from '@/components/p6/useP6ExportScope';
import {useP6ExportPolicy} from '@/components/p6/P6ExportPolicy';
import {authorizeP6Copy} from '@/lib/p6-ui/exportAuthorization';
import html2canvas from "html2canvas";
import { Copy, Expand, Minimize2 } from "lucide-react";
import P6IconButton from "@/components/p6/P6IconButton";
import { useP6FullscreenSurface } from "@/components/p6/P6FullscreenSurface";
import { useP6SelectorLanguage } from '@/components/p6/p6SelectorLanguage';
import { getP6AnalyticsCopy } from '@/lib/p6-ui/analyticsCopy';

type CopyStatus = "idle" | "copying" | "encoding" | "clipboard" | "copied" | "downloaded" | "error" | "expanding" | "fullscreen-error";

async function boundedCopyStep<T>(operation: Promise<T>, stage: string, milliseconds = 15000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([operation, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`Copie : délai dépassé (${stage}).`)), milliseconds);
    })]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function downloadPng(blob: Blob, fileName: string) {
  const link = document.createElement("a");
  link.download = `${fileName}.png`;
  const url = URL.createObjectURL(blob);
  link.href = url;
  try { link.click(); }
  finally { setTimeout(() => URL.revokeObjectURL(url), 30_000); }
}

function canvasContext(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(640, Math.min(12000, width));
  canvas.height = Math.max(360, Math.min(12000, height));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas indisponible");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  return { canvas, context };
}

function wrapText(context: CanvasRenderingContext2D, value: string, width: number) {
  const words = value.trim().split(/\s+/);
  const lines: string[] = [];
  let line = "";
  words.forEach((word) => {
    const candidate = line ? `${line} ${word}` : word;
    if (context.measureText(candidate).width > width && line) {
      lines.push(line);
      line = word;
    } else line = candidate;
  });
  if (line) lines.push(line);
  return lines.length ? lines : ["—"];
}

function tableFallback(target: HTMLElement, label: string) {
  const table = target.querySelector("table");
  if (!table) return null;
  const rows = Array.from(table.querySelectorAll("tr")).slice(0, 250);
  const visibleCells=(row:Element)=>Array.from(row.children).filter(cell=>getComputedStyle(cell).display!=='none');
  const columnCount = Math.max(1, ...rows.map((row) => visibleCells(row).length));
  const columnWidth = 220;
  const rowHeight = 58;
  const titleHeight = 76;
  const { canvas, context } = canvasContext(columnCount * columnWidth + 48, titleHeight + rows.length * rowHeight + 30);
  context.fillStyle = "#0f172a";
  context.font = "700 24px Arial";
  context.fillText(label, 24, 42);
  rows.forEach((row, rowIndex) => {
    const cells = visibleCells(row);
    cells.forEach((cell, columnIndex) => {
      const x = 24 + columnIndex * columnWidth;
      const y = titleHeight + rowIndex * rowHeight;
      context.fillStyle = rowIndex === 0 ? "#f0f9ff" : rowIndex % 2 ? "#ffffff" : "#f8fafc";
      context.fillRect(x, y, columnWidth, rowHeight);
      context.strokeStyle = "#cbd5e1";
      context.strokeRect(x, y, columnWidth, rowHeight);
      context.fillStyle = rowIndex === 0 ? "#475569" : "#0f172a";
      context.font = rowIndex === 0 ? "700 12px Arial" : "13px Arial";
      wrapText(context, (cell.textContent || "—").replace(/\s+/g, " "), columnWidth - 18).slice(0, 3).forEach((line, lineIndex) => context.fillText(line, x + 9, y + 19 + lineIndex * 16));
    });
  });
  return canvas;
}

function semanticGantt(target: HTMLElement, label: string) {
  const rows = [...target.querySelectorAll<HTMLElement>("[data-gantt-row], div.absolute.left-0.grid")];
  if (!rows.length) return null;
  rows.forEach((row) => {
    if (row.dataset.start) return;
    const fixed = row.children.item(0);
    const cells = fixed ? [...fixed.children] : [];
    const parseFrenchDate = (value: string) => {
      const match = value.match(/(\d{2})\/(\d{2})\/(\d{4})/);
      return match ? `${match[3]}-${match[2]}-${match[1]}T12:00:00Z` : new Date().toISOString();
    };
    row.dataset.project = cells[0]?.textContent?.trim() || "Projet";
    row.dataset.task = cells[1]?.textContent?.trim() || "Tâche";
    row.dataset.owner = cells[2]?.textContent?.trim() || "Non affecté";
    row.dataset.startLabel = cells[3]?.textContent?.trim() || "—";
    row.dataset.endLabel = cells[4]?.textContent?.trim() || "—";
    row.dataset.start = parseFrenchDate(row.dataset.startLabel);
    row.dataset.end = parseFrenchDate(row.dataset.endLabel);
    const progressText = cells[7]?.textContent || row.textContent || "0";
    row.dataset.progress = progressText.match(/(\d+(?:[,.]\d+)?)\s*%/)?.[1]?.replace(",", ".") || "0";
    row.dataset.critical = /Oui/i.test(cells[10]?.textContent || "") ? "true" : "false";
    row.dataset.overdue = row.querySelector(".bg-amber-300") ? "true" : "false";
    row.dataset.milestone = row.querySelector(".rotate-45.bg-emerald-500") ? "true" : "false";
  });
  const width = 1900;
  const left = 560;
  const top = 116;
  const rowHeight = 52;
  const height = Math.max(480, top + rows.length * rowHeight + 86);
  const { canvas, context } = canvasContext(width, height);
  const starts = rows.map((row) => Date.parse(row.dataset.start || "")).filter(Number.isFinite);
  const ends = rows.map((row) => Date.parse(row.dataset.end || "")).filter(Number.isFinite);
  const minDate = starts.length ? Math.min(...starts) : Date.now();
  const maxDate = ends.length ? Math.max(...ends) : minDate + 86_400_000;
  const range = Math.max(86_400_000, maxDate - minDate);
  const chartWidth = width - left - 50;
  context.fillStyle = "#0f172a";
  context.font = "700 25px Arial";
  context.fillText(label, 28, 40);
  context.fillStyle = "#64748b";
  context.font = "13px Arial";
  context.fillText("Planification, avancement, retards, jalons et chemin critique", 28, 66);
  context.fillStyle = "#f0f9ff";
  context.fillRect(24, 84, width - 48, 42);
  context.fillStyle = "#475569";
  context.font = "700 12px Arial";
  ["Projet", "Tâche", "Ressource", "Début", "Fin"].forEach((value, index) => context.fillText(value, 34 + [0, 135, 340, 438, 498][index], 109));
  for (let tick = 0; tick <= 10; tick += 1) {
    const x = left + (chartWidth * tick) / 10;
    context.strokeStyle = "#e2e8f0";
    context.beginPath(); context.moveTo(x, 84); context.lineTo(x, height - 54); context.stroke();
    const stamp = new Date(minDate + (range * tick) / 10);
    context.fillStyle = "#64748b"; context.font = "11px Arial";
    context.fillText(new Intl.DateTimeFormat("fr-FR", { month: "short", year: "2-digit" }).format(stamp), x + 3, 109);
  }
  rows.forEach((row, index) => {
    const y = top + index * rowHeight;
    context.fillStyle = index % 2 ? "#ffffff" : "#f8fafc";
    context.fillRect(24, y, width - 48, rowHeight);
    context.strokeStyle = "#e2e8f0"; context.beginPath(); context.moveTo(24, y + rowHeight); context.lineTo(width - 24, y + rowHeight); context.stroke();
    const project = row.dataset.project || "Projet";
    const task = row.dataset.task || "Tâche";
    const owner = row.dataset.owner || "Non affecté";
    context.fillStyle = "#4338ca"; context.font = "700 12px Arial"; context.fillText(project.slice(0, 18), 34, y + 31);
    context.fillStyle = "#0f172a"; context.font = "12px Arial"; context.fillText(task.slice(0, 31), 169, y + 31);
    context.fillStyle = "#475569"; context.fillText(owner.slice(0, 15), 374, y + 31);
    context.font = "11px Arial"; context.fillText(row.dataset.startLabel || "—", 462, y + 31); context.fillText(row.dataset.endLabel || "—", 522, y + 31);
    const start = Date.parse(row.dataset.start || "");
    const end = Date.parse(row.dataset.end || "");
    const x = left + ((Number.isFinite(start) ? start : minDate) - minDate) / range * chartWidth;
    const barWidth = Math.max(16, (((Number.isFinite(end) ? end : start) - (Number.isFinite(start) ? start : minDate)) / range) * chartWidth);
    const progress = Math.max(0, Math.min(100, Number(row.dataset.progress || 0)));
    const milestone = row.dataset.milestone === "true";
    if (milestone) {
      context.save(); context.translate(x + 8, y + 26); context.rotate(Math.PI / 4); context.fillStyle = "#10b981"; context.fillRect(-7, -7, 14, 14); context.restore();
    } else {
      context.fillStyle = row.dataset.critical === "true" ? "#fb7185" : row.dataset.overdue === "true" ? "#fcd34d" : "#c7d2fe";
      context.fillRect(x, y + 15, Math.min(chartWidth - (x - left), barWidth), 23);
      context.fillStyle = "#4f46e5";
      context.fillRect(x, y + 15, Math.min(chartWidth - (x - left), barWidth * progress / 100), 23);
      context.fillStyle = "#0f172a"; context.font = "700 10px Arial"; context.fillText(`${Math.round(progress)} %`, x + 5, y + 31);
    }
  });
  context.fillStyle = "#475569"; context.font = "700 11px Arial";
  context.fillText("Indigo clair : travail restant · Indigo : avancement · Ambre : retard · Rose : chemin critique · Vert : jalon", 28, height - 24);
  return canvas;
}

function semanticTimeline(target: HTMLElement, label: string) {
  const rows = [...target.querySelectorAll<HTMLElement>("[data-timeline-card], button.group")];
  if (!rows.length) return null;
  rows.forEach((row) => {
    if (row.dataset.title) return;
    const title = row.querySelector("h3")?.textContent?.trim() || "Projet";
    const paragraphs = [...row.querySelectorAll("p")];
    const texts = [...row.querySelectorAll("span")].map((element) => element.textContent?.trim() || "");
    row.dataset.title = title;
    row.dataset.client = paragraphs[0]?.textContent?.trim() || "Projet interne";
    row.dataset.start = texts.find((value) => /\d{2}\s+\w+\.?\s+\d{4}/i.test(value)) || "—";
    row.dataset.end = texts.filter((value) => /\d{2}\s+\w+\.?\s+\d{4}/i.test(value))[1] || "—";
    row.dataset.progress = texts.find((value) => /^\d+\s*%$/.test(value))?.replace("%", "").trim() || "0";
    row.dataset.risks = texts.find((value) => value.includes("risque"))?.match(/\d+/)?.[0] || "0";
    row.dataset.nc = texts.find((value) => /\bNC\b/.test(value))?.match(/\d+/)?.[0] || "0";
    row.dataset.actions = texts.find((value) => value.includes("action"))?.match(/\d+/)?.[0] || "0";
    row.dataset.owner = paragraphs.find((value) => value.textContent?.includes("Responsable") || value.querySelector("svg"))?.textContent?.trim() || paragraphs[1]?.textContent?.trim() || "À affecter";
    row.dataset.milestone = paragraphs.at(-1)?.textContent?.trim() || "Non renseigné";
    row.dataset.status = texts.find((value) => ["Ouvert", "En cours", "Clos", "Bloqué", "Annulé", "En attente"].includes(value)) || "Ouvert";
    row.dataset.alert = row.className.includes("rose") || Boolean(row.querySelector(".bg-rose-400")) ? "true" : "false";
  });
  const cardWidth = 300;
  const gap = 34;
  const width = Math.max(1280, 90 + rows.length * (cardWidth + gap));
  const height = 720;
  const { canvas, context } = canvasContext(width, height);
  context.fillStyle = "#0f172a"; context.font = "700 25px Arial"; context.fillText(label, 28, 40);
  context.fillStyle = "#64748b"; context.font = "13px Arial"; context.fillText("Ordre croissant des dates de fin projet", 28, 66);
  const axisY = 360;
  context.fillStyle = "#a5b4fc"; context.fillRect(44, axisY - 4, width - 90, 8);
  rows.forEach((row, index) => {
    const x = 55 + index * (cardWidth + gap);
    const above = index % 2 === 0;
    const y = above ? 100 : 414;
    const color = row.dataset.alert === "true" ? "#fb7185" : row.dataset.status === "Clos" ? "#34d399" : "#fcd34d";
    context.fillStyle = "#ffffff"; context.strokeStyle = "#cbd5e1"; context.lineWidth = 1.5; context.fillRect(x, y, cardWidth, 218); context.strokeRect(x, y, cardWidth, 218);
    context.fillStyle = color; context.fillRect(x, y, cardWidth, 8);
    context.fillStyle = "#0f172a"; context.font = "700 14px Arial"; wrapText(context, row.dataset.title || "Projet", cardWidth - 28).slice(0, 2).forEach((line, lineIndex) => context.fillText(line, x + 14, y + 36 + lineIndex * 18));
    context.fillStyle = "#64748b"; context.font = "12px Arial"; context.fillText((row.dataset.client || "Projet interne").slice(0, 38), x + 14, y + 78);
    context.fillText(`${row.dataset.start || "—"}  →  ${row.dataset.end || "—"}`, x + 14, y + 105);
    context.fillStyle = "#e0e7ff"; context.fillRect(x + 14, y + 123, cardWidth - 28, 10);
    context.fillStyle = "#4f46e5"; context.fillRect(x + 14, y + 123, (cardWidth - 28) * Math.max(0, Math.min(100, Number(row.dataset.progress || 0))) / 100, 10);
    context.fillStyle = "#334155"; context.font = "700 11px Arial"; context.fillText(`${row.dataset.progress || 0} % · ${row.dataset.risks || 0} risque(s) · ${row.dataset.nc || 0} NC · ${row.dataset.actions || 0} action(s)`, x + 14, y + 154);
    context.fillText(`Responsable : ${row.dataset.owner || "À affecter"}`, x + 14, y + 178);
    context.fillText(`Jalon : ${row.dataset.milestone || "Non renseigné"}`, x + 14, y + 199);
    context.strokeStyle = color; context.lineWidth = 2; context.beginPath(); context.moveTo(x + cardWidth / 2, above ? y + 218 : axisY); context.lineTo(x + cardWidth / 2, above ? axisY : y); context.stroke();
    context.save(); context.translate(x + cardWidth / 2, axisY); context.rotate(Math.PI / 4); context.fillStyle = color; context.fillRect(-8, -8, 16, 16); context.restore();
  });
  return canvas;
}

function semanticRiskMatrix(target: HTMLElement, label: string) {
  const cells = [...target.querySelectorAll<HTMLElement>("[data-risk-cell], .min-h-14")].slice(0, 16);
  if (!cells.length) return null;
  cells.forEach((cell, index) => {
    if (cell.dataset.probability) return;
    cell.dataset.probability = String((index % 4) + 1);
    cell.dataset.impact = String(4 - Math.floor(index / 4));
    cell.dataset.count = cell.textContent?.trim() || "0";
  });
  const { canvas, context } = canvasContext(1160, 720);
  context.fillStyle = "#0f172a"; context.font = "700 25px Arial"; context.fillText(label, 28, 40);
  context.fillStyle = "#64748b"; context.font = "13px Arial"; context.fillText("Probabilité × impact · nombre de risques par cellule", 28, 66);
  const left = 180; const top = 130; const cellWidth = 225; const cellHeight = 110;
  ["Improbable", "Possible", "Probable", "Très probable"].forEach((value, index) => { context.fillStyle = "#475569"; context.font = "700 13px Arial"; context.textAlign = "center"; context.fillText(value, left + index * cellWidth + cellWidth / 2, 108); });
  ["Faible", "Moyen", "Sérieux", "Majeur"].forEach((value, reverseIndex) => { const index = 3 - reverseIndex; context.textAlign = "right"; context.fillStyle = "#475569"; context.fillText(value, left - 18, top + index * cellHeight + cellHeight / 2 + 5); });
  cells.forEach((cell) => {
    const probability = Number(cell.dataset.probability || 1);
    const impact = Number(cell.dataset.impact || 1);
    const score = probability * impact;
    const x = left + (probability - 1) * cellWidth;
    const y = top + (4 - impact) * cellHeight;
    context.fillStyle = score >= 12 ? "#fb7185" : score >= 8 ? "#fb923c" : score >= 4 ? "#fcd34d" : "#86efac";
    context.fillRect(x + 3, y + 3, cellWidth - 6, cellHeight - 6);
    context.fillStyle = "#0f172a"; context.font = "700 28px Arial"; context.textAlign = "center"; context.fillText(cell.dataset.count || "0", x + cellWidth / 2, y + cellHeight / 2 + 10);
  });
  context.textAlign = "left"; context.font = "700 12px Arial"; context.fillStyle = "#166534"; context.fillText("● Négligeable", 180, 610); context.fillStyle = "#a16207"; context.fillText("● Significatif", 390, 610); context.fillStyle = "#c2410c"; context.fillText("● Critique", 600, 610); context.fillStyle = "#be123c"; context.fillText("● Inacceptable", 790, 610);
  return canvas;
}

function semanticWbs(target: HTMLElement, label: string) {
  const visual = target.matches('[data-visual-kind="wbs"]')
    ? target
    : target.querySelector<HTMLElement>('[data-visual-kind="wbs"]');
  if (!visual) return null;

  const columns = [...visual.querySelectorAll<HTMLElement>("[data-wbs-column]")];
  const rows = [...visual.querySelectorAll<HTMLTableRowElement>("[data-wbs-row]")];
  if (!columns.length || !rows.length) return null;

  const rowHeight = 42;
  const margin = 24;
  const firstRow = 100;
  const columnWidths = [120, 410, 86, 174, 103, 103, 100, 112];
  const width = margin * 2 + columnWidths.reduce((sum, value) => sum + value, 0);
  const height = firstRow + rows.length * rowHeight + margin;
  const { canvas, context } = canvasContext(width, height);
  const text = (value: string, x: number, y: number, available: number) => {
    let clipped = value.trim().replace(/\s+/g, " ");
    if (context.measureText(clipped).width > available) {
      while (clipped && context.measureText(clipped + "…").width > available) clipped = clipped.slice(0, -1);
      clipped += "…";
    }
    context.fillText(clipped, x, y);
  };

  context.fillStyle = "#0f172a";
  context.font = "700 23px Arial";
  text(label, margin, 38, width - margin * 2);

  context.fillStyle = "#eef2ff";
  context.fillRect(margin, 58, width - margin * 2, rowHeight);
  context.fillStyle = "#312e81";
  context.font = "700 13px Arial";
  let headerX = margin;
  columns.forEach((column, index) => {
    text(column.textContent ?? "", headerX + 8, 83, columnWidths[index] - 16);
    headerX += columnWidths[index];
  });

  rows.forEach((row, index) => {
    const y = firstRow + index * rowHeight;
    context.fillStyle = index === 0 ? "#eef2ff" : index % 2 ? "#ffffff" : "#f8fafc";
    context.fillRect(margin, y, width - margin * 2, rowHeight);
    context.fillStyle = "#0f172a";
    context.font = index === 0 ? "700 13px Arial" : "13px Arial";
    let x = margin;
    [...row.cells].forEach((cell, cellIndex) => {
      const indent = cellIndex === 1 ? Math.min(Number(row.dataset.wbsDepth) || 0, 10) * 16 : 0;
      text(cell.textContent ?? "", x + 8 + indent, y + 26, columnWidths[cellIndex] - 16 - indent);
      x += columnWidths[cellIndex];
    });
  });
  return canvas;
}

function semanticWbsGraph(visual: HTMLElement, label: string) {
  const diagram = visual.querySelector<HTMLElement>("[data-wbs-graph-width]");
  if (!diagram) return null;
  const width = Number(diagram.dataset.wbsGraphWidth);
  const height = Number(diagram.dataset.wbsGraphHeight) + 54;
  const scale = Math.min(1, 12000 / Math.max(width, height));
  const { canvas, context } = canvasContext(width * scale, height * scale);
  context.scale(scale, scale);
  context.fillStyle = "#0f172a";
  context.font = "700 20px Arial";
  context.fillText(label, 16, 30, width - 32);
  const bounds = (element: HTMLElement) => ({
    x: parseFloat(element.style.left),
    y: 54 + parseFloat(element.style.top),
    width: parseFloat(element.style.width),
    height: parseFloat(element.style.height),
  });
  context.fillStyle = "#818cf8";
  diagram.querySelectorAll<HTMLElement>("[data-wbs-connector]").forEach(element => {
    const box = bounds(element);
    context.fillRect(box.x, box.y, box.width, box.height);
  });
  diagram.querySelectorAll<HTMLElement>("[data-wbs-card]").forEach(element => {
    const box = bounds(element);
    context.fillStyle = element.hasAttribute("data-wbs-root") ? "#eef2ff" : "#ffffff";
    context.fillRect(box.x, box.y, box.width, box.height);
    context.strokeStyle = "#cbd5e1";
    context.strokeRect(box.x, box.y, box.width, box.height);
    context.fillStyle = "#0f172a";
    element.querySelectorAll<HTMLElement>("[data-wbs-card-text]").forEach((line, index) => {
      context.font = (index === 1 ? "700 14px" : "12px") + " Arial";
      context.fillText(line.textContent?.trim() ?? "", box.x + 10, box.y + 23 + index * 18, box.width - 20);
    });
  });
  return canvas;
}

function semanticFallback(target: HTMLElement, label: string) {
  const visual = target.matches("[data-visual-kind]") ? target : target.querySelector<HTMLElement>("[data-visual-kind]") || target;
  const content = visual.textContent || "";
  const kind = visual.dataset.visualKind
    || (content.includes("Planification détaillée") ? "gantt" : "")
    || (content.includes("Trajectoire complète") ? "timeline" : "")
    || (content.includes("Décomposition indépendante du projet") ? "wbs" : "")
    || (content.includes("Matrice des risques 4 × 4") ? "risk-matrix" : "");
  if (kind === "gantt") return semanticGantt(visual, label);
  if (kind === "timeline") return semanticTimeline(visual, label);
  if (kind === "wbs") return semanticWbs(visual, label);
  if (kind === "wbs-graph") return semanticWbsGraph(visual, label);
  if (kind === "risk-matrix") return semanticRiskMatrix(visual, label);
  return null;
}

async function svgFallback(target: HTMLElement, label: string) {
  const svg = [...target.querySelectorAll<SVGElement>("svg[data-visual-svg], svg.recharts-surface")]
    .filter((item) => item.getBoundingClientRect().width >= 220 && item.getBoundingClientRect().height >= 120)
    .sort((a, b) => b.getBoundingClientRect().width * b.getBoundingClientRect().height - a.getBoundingClientRect().width * a.getBoundingClientRect().height)[0];
  if (!svg) return null;
  const clone = svg.cloneNode(true) as SVGElement;
  const sourceNodes = [svg, ...svg.querySelectorAll<SVGElement>("*")];
  const cloneNodes = [clone, ...clone.querySelectorAll<SVGElement>("*")];
  const visualProperties = [
    "color", "fill", "fill-opacity", "font-family", "font-size", "font-style",
    "font-weight", "opacity", "stroke", "stroke-dasharray", "stroke-linecap",
    "stroke-linejoin", "stroke-opacity", "stroke-width", "text-anchor",
  ];
  sourceNodes.forEach((source, index) => {
    const targetNode = cloneNodes[index];
    if (!targetNode) return;
    const computed = getComputedStyle(source);
    visualProperties.forEach((property) => {
      const value = computed.getPropertyValue(property);
      if (value) targetNode.style.setProperty(property, value);
    });
  });
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const bounds = svg.getBoundingClientRect();
  const width = Math.max(900, Math.ceil(bounds.width));
  const height = Math.max(420, Math.ceil(bounds.height));
  if (!clone.getAttribute("viewBox")) clone.setAttribute("viewBox", `0 0 ${Math.ceil(bounds.width)} ${Math.ceil(bounds.height)}`);
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  const blob = new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    await boundedCopyStep(new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error("SVG illisible")); image.src = url; }), "image SVG");
    const legends = [...target.querySelectorAll<HTMLElement>(".recharts-legend-item")].flatMap(item => {
      const text = item.querySelector<HTMLElement>(".recharts-legend-item-text")?.textContent?.trim();
      if (!text) return [];
      const icon = item.querySelector<SVGElement>(".recharts-legend-icon");
      const iconStyle = icon ? getComputedStyle(icon) : null;
      const color = iconStyle?.fill && iconStyle.fill !== "none" ? iconStyle.fill : iconStyle?.stroke;
      return [{ text, color: color && color !== "none" ? color : getComputedStyle(item).color }];
    });
    const legendHeight = legends.length ? 54 + Math.ceil(legends.length / 3) * 24 : 0;
    if(target.matches('[data-p6-chart-card]')){
      // Keep the real SVG, but include the frame's actual static context and
      // readout. A bare SVG drops HTML quantitative legends and exact values.
      // Never execute render props or reconstruct/fabricate chart data here.
      const probe=canvasContext(width+48,360).context;
      const title=target.querySelector('header h3')?.textContent?.trim()||label;
      const description=target.querySelector('header p')?.textContent?.trim()||'';
      probe.font='700 24px Arial';const titleLines=wrapText(probe,title,width);
      probe.font='13px Arial';const descriptionLines=description?wrapText(probe,description,width):[];
      const headerHeight=36+titleLines.length*30+descriptionLines.length*19+16;
      const staticLegend=[...target.querySelectorAll<HTMLElement>('[data-p6-copy-legend] > span')].map(item=>{
        const swatch=item.querySelector('i,[aria-hidden="true"]');
        return {text:item.textContent?.trim()||'',color:swatch?getComputedStyle(swatch).backgroundColor:undefined};
      }).filter(item=>item.text);
      const readout=[...target.querySelectorAll<HTMLElement>('[data-p6-chart-readout] dl > div')].map(row=>{
        const name=row.querySelector('dt')?.textContent?.trim()||'';
        const values=[...row.querySelectorAll('dd > span')].map(item=>item.textContent?.trim()).filter(Boolean).join(' · ');
        const swatch=row.querySelector('dt [aria-hidden="true"],dd [aria-hidden="true"]');
        return {text:`${name} — ${values}`,color:swatch?getComputedStyle(swatch).backgroundColor:undefined};
      });
      const mapReadout=target.querySelector<HTMLTableElement>('[data-p6-map-readout] table');
      const mapTotal=target.querySelector('[data-p6-map-national-total]')?.textContent?.trim();
      const mapCaption=mapReadout?.caption?.textContent?.trim();
      const mapRows=mapReadout?[...mapReadout.rows].map(row=>({
        text:[...row.cells].map(cell=>cell.textContent?.trim()).filter(Boolean).join(' · '), color:undefined,
      })):[];
      const readoutTitle=target.querySelector('[data-p6-chart-readout] > p')?.textContent?.trim();
      const rows=[
        ...legends, ...staticLegend,
        ...(mapTotal?[{text:mapTotal,color:undefined}]:[]),
        ...(mapCaption?[{text:mapCaption,color:undefined}]:[]),
        ...mapRows,
        ...(readoutTitle?[{text:readoutTitle,color:undefined}]:[]),
        ...readout,
      ].map(row=>({...row,lines:wrapText(probe,row.text,width-22)}));
      const footerHeight=rows.length?24+rows.reduce((sum,row)=>sum+row.lines.length*18+8,0):0;
      const copyHeight=headerHeight+height+footerHeight+24;
      if(copyHeight>12000)throw new Error('La carte est trop longue pour une copie lisible. Utilisez son export.');
      const result=canvasContext(width+48,copyHeight),surfaceStyle=getComputedStyle(target);
      result.context.fillStyle=surfaceStyle.backgroundColor;
      result.context.fillRect(0,0,result.canvas.width,result.canvas.height);
      result.context.fillStyle=surfaceStyle.color;result.context.font='700 24px Arial';
      titleLines.forEach((line,index)=>result.context.fillText(line,24,32+index*30));
      result.context.font='13px Arial';
      descriptionLines.forEach((line,index)=>result.context.fillText(line,24,36+titleLines.length*30+index*19));
      result.context.drawImage(image,24,headerHeight,width,height);
      let cursor=headerHeight+height+22;
      for(const row of rows){
        if(row.color){result.context.fillStyle=row.color;result.context.fillRect(24,cursor-10,10,10);}
        result.context.fillStyle=surfaceStyle.color;result.context.font='13px Arial';
        row.lines.forEach((line,index)=>result.context.fillText(line,46,cursor+index*18));cursor+=row.lines.length*18+8;
      }
      return result.canvas;
    }
    const result = canvasContext(width + 48, height + 92 + legendHeight);
    const surfaceStyle = getComputedStyle(target);
    const background = surfaceStyle.backgroundColor;
    if (background && background !== "rgba(0, 0, 0, 0)" && background !== "transparent") {
      result.context.fillStyle = background;
      result.context.fillRect(0, 0, result.canvas.width, result.canvas.height);
    }
    const textColor = surfaceStyle.color;
    result.context.fillStyle = textColor;
    result.context.font = "700 24px Arial";
    result.context.fillText(label, 24, 40);
    result.context.drawImage(image, 24, 68, width, height);
    if (legends.length) {
      result.context.fillStyle = textColor; result.context.font = "700 13px Arial"; result.context.fillText("Légende", 24, height + 100);
      legends.forEach((legend, index) => { const column = index % 3; const row = Math.floor(index / 3); result.context.fillStyle = legend.color; result.context.fillRect(24 + column * 300, height + 116 + row * 24, 12, 12); result.context.fillStyle = textColor; result.context.font = "12px Arial"; result.context.fillText(legend.text, 44 + column * 300, height + 127 + row * 24); });
    }
    return result.canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function renderTarget(target: HTMLElement, label: string) {
  const semantic = semanticFallback(target, label);
  if (semantic) return semantic;
  const captureTarget = target.querySelector<HTMLElement>(
    "[data-visual-diagram], .overscroll-contain, .overflow-x-auto.rounded-2xl",
  ) || target;
  const width = Math.max(captureTarget.scrollWidth, captureTarget.clientWidth, 1);
  const height = Math.max(captureTarget.scrollHeight, captureTarget.clientHeight, 1);
  // Les tableaux et les grands diagrammes SVG sont reconstruits en image dédiée.
  // Cela évite les captures vides produites par certains navigateurs sur les zones
  // scrollables, Recharts, PERT, WBS, timelines et chaînes d'audit.
  if (captureTarget.querySelector("table")) {
    const table = tableFallback(captureTarget, label);
    if (table) return table;
  }
  const diagram = await svgFallback(captureTarget, label);
  if (diagram) return diagram;
  try {
    return await html2canvas(captureTarget, {
      backgroundColor: "#ffffff",
      scale: Math.min(2, 12000 / Math.max(width, height)),
      useCORS: true,
      logging: false,
      width,
      height,
      windowWidth: Math.max(document.documentElement.clientWidth, width),
      windowHeight: Math.max(document.documentElement.clientHeight, height),
      scrollX: 0,
      scrollY: 0,
      onclone: (_document: Document, clone: HTMLElement) => {
        clone.classList.add("project-visual-clone");
        clone.style.width = `${width}px`;
        clone.style.height = `${height}px`;
        clone.style.maxWidth = "none";
        clone.style.maxHeight = "none";
        clone.style.overflow = "visible";
        clone.style.background = "#ffffff";
        clone.querySelectorAll<HTMLElement>("[data-visual-scroll]").forEach((element) => {
          element.style.maxHeight = "none";
          element.style.overflow = "visible";
        });
      },
    } as Parameters<typeof html2canvas>[1]);
  } catch {
    throw new Error("La représentation visuelle ne peut pas être générée.");
  }
}

export default function ProjectVisualActions({ targetRef, fileName, label,betweenActions,canCopy=true,showUnavailableCopy=false,copyData,copyDisabledReason,onExpandedChange,copyScope,authorizeExpand }: { targetRef: RefObject<HTMLElement | null>; fileName: string; label: string;betweenActions?:ReactNode;canCopy?:boolean;showUnavailableCopy?:boolean;copyData?:string;copyScope?:string;copyDisabledReason?:string;onExpandedChange?:(expanded:boolean)=>void;authorizeExpand?:(signal:AbortSignal)=>Promise<void> }) {
  const copy = getP6AnalyticsCopy(useP6SelectorLanguage());
  const exportPolicy=useP6ExportPolicy();
  const effectiveCanCopy=canCopy&&(!exportPolicy||(exportPolicy.copy?.allowed??exportPolicy.allowed));
  const action = useP6ExportScope(JSON.stringify([fileName, label, effectiveCanCopy, copyData, copyScope, Boolean(authorizeExpand)]));
  const [feedbackState, setStatus] = useState<{scope:string;signal:AbortSignal;status:CopyStatus}|null>(null);
  const status = feedbackState?.scope===action.key&&!feedbackState.signal.aborted ? feedbackState.status : "idle";
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(()=>()=>{if(feedbackTimer.current)clearTimeout(feedbackTimer.current);},[]);
  const { expanded, toggleFullscreen } = useP6FullscreenSurface(targetRef,onExpandedChange);

  async function copyVisual() {
    if(!effectiveCanCopy)return;
    const signal = action.begin();
    if (!signal) return;
    const updateStatus = (next: CopyStatus, resetAfter = 0) => {
      if (signal.aborted) return;
      if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
      setStatus({scope:action.key,signal,status:next});
      if (resetAfter) feedbackTimer.current=setTimeout(()=>setStatus(current=>current?.signal===signal?null:current),resetAfter);
    };
    const target = targetRef.current;
    try {
      if (!target?.isConnected) { updateStatus("error",6000); return; }
      const targetIsCurrent = () => !signal.aborted && target.isConnected && targetRef.current === target;
      // Explicit opt-in only. Existing Golden consumers retain visual copying.
      if(copyData!==undefined){
        updateStatus('clipboard');
        try {
          const clipboard=navigator.clipboard;
          if(exportPolicy){
            // Acquire clipboard activation on click. The browser only receives the
            // text once fresh authority and the current data scope are confirmed.
            const approvedText=boundedCopyStep(authorizeP6Copy(exportPolicy),'autorisation').then(()=>{
              if(!targetIsCurrent())throw Error('Surface de copie remplacée.');
              return copyData;
            });
            if(clipboard?.write&&typeof ClipboardItem!=='undefined'){
              const payload=approvedText.then(text=>new Blob([text],{type:'text/plain'}));
              void payload.catch(()=>undefined);
              try{
                await boundedCopyStep(clipboard.write([new ClipboardItem({'text/plain':payload})]),'presse-papiers');
                await approvedText;
                updateStatus('copied',6000);
                return;
              }catch{ /* Browsers without deferred ClipboardItem support use writeText. */ }
            }
            const text=await approvedText;
            if(!targetIsCurrent())return;
            await boundedCopyStep(clipboard.writeText(text),'données');
          }else{
            await boundedCopyStep(clipboard.writeText(copyData),'données');
          }
          updateStatus('copied',6000);
        }catch{updateStatus('error',6000);}
        return;
      }
      updateStatus("copying");
      const renderCurrentTarget = () => {
        if (!targetIsCurrent()) throw new Error("Surface de copie remplacée.");
        return renderTarget(target,label);
      };
      const rendered = boundedCopyStep(exportPolicy?authorizeP6Copy(exportPolicy).then(renderCurrentTarget):renderCurrentTarget(), "représentation", 30000);
      const encoded = rendered.then(async canvas => {
        if (!targetIsCurrent()) throw new Error("Surface de copie remplacée.");
        updateStatus("encoding");
        const blob = await boundedCopyStep(new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png", 1)), "encodage PNG");
        if (!blob) throw new Error("Encodage PNG indisponible.");
        if (!targetIsCurrent()) throw new Error("Surface de copie remplacée.");
        return blob;
      });
      // Request clipboard access during the click, not after asynchronous image
      // rendering has consumed the browser's transient user activation.
      let clipboardWrite: Promise<boolean> = Promise.resolve(false);
      if (navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
        try {
          clipboardWrite = navigator.clipboard.write([new ClipboardItem({ "image/png": encoded })]).then(() => true, () => false);
        } catch { /* Unsupported promise-backed items retain the explicit PNG fallback. */ }
      }
      let blob: Blob;
      try { blob = await encoded; }
      catch { if(targetIsCurrent())updateStatus("error",6000);else updateStatus("idle"); return; }
      updateStatus("clipboard");
      try {
        if (await boundedCopyStep(clipboardWrite, "presse-papiers")) {
          updateStatus("copied",6000);
          return;
        }
      } catch { /* A denied or unanswered request must not leave the action busy. */ }
      if (!targetIsCurrent()) { updateStatus("idle"); return; }
      try {
        downloadPng(blob, fileName);
        updateStatus("downloaded",6000);
      } catch { updateStatus("error",6000); }
    } finally {
      action.finish(signal);
    }
  }

  async function expandVisual() {
    if (!authorizeExpand || expanded) { toggleFullscreen(); return; }
    const target = targetRef.current;
    if (!target?.isConnected) return;
    const signal = action.begin();
    if (!signal) return;
    if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    setStatus({scope:action.key,signal,status:"expanding"});
    try {
      await boundedCopyStep(authorizeExpand(signal),"autorisation");
      if (!signal.aborted && target.isConnected && targetRef.current === target) toggleFullscreen();
      if (!signal.aborted) setStatus(null);
    } catch {
      if (!signal.aborted) setStatus({scope:action.key,signal,status:"fullscreen-error"});
    } finally {
      action.finish(signal);
    }
  }

  const busy = status === "copying" || status === "encoding" || status === "clipboard" || status === "expanding";
  const feedback = status === "copying" ? copy.preparing : status === "encoding" ? copy.encoding : status === "clipboard" ? copy.copying : status === "copied" ? (copyData===undefined ? copy.imageCopied : copy.dataCopied) : status === "downloaded" ? copy.pngDownloaded : status === "fullscreen-error" ? copy.fullscreenError : status === "error" ? copy.copyError : "";
  return <div className="project-visual-actions flex flex-wrap items-center gap-2">{feedback && <span role="status" aria-live="polite" className={`rounded-md border px-2 py-1 text-[10px] font-semibold ${status === "error" || status === "fullscreen-error" ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300" : "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"}`}>{feedback}</span>}
    <span data-p6-consultation-icons className="inline-flex shrink-0 items-center gap-2">
      {(canCopy||showUnavailableCopy)&&<P6IconButton data-p6-consultation-action="copy" disabled={busy||!effectiveCanCopy} onClick={() => void copyVisual()} label={`${copy.copy} ${label}`} tooltip={!effectiveCanCopy ? copyDisabledReason ?? copy.copyUnavailable : busy ? copy.copyBusy : copy.copy}><Copy aria-hidden className="h-4 w-4" /></P6IconButton>}
      <P6IconButton data-p6-consultation-action="expand" disabled={Boolean(authorizeExpand)&&busy&&!expanded} onClick={authorizeExpand?()=>void expandVisual():toggleFullscreen} label={`${expanded ? copy.collapse : copy.expand} ${label}`} tooltip={expanded ? copy.collapse : copy.expand}>{expanded ? <Minimize2 aria-hidden className="h-4 w-4" /> : <Expand aria-hidden className="h-4 w-4" />}</P6IconButton>
    </span>
    {betweenActions&&<span data-p6-consultation-export className="ml-1 inline-flex shrink-0 items-center">{betweenActions}</span>}
  </div>;
}
