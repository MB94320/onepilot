import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
const read = (path: string) => readFileSync(path, "utf8");

test("Table tokens exist for both themes, with distinct hover/selected/focus", () => {
  const css = read("src/components/p6/p6.css");
  for (const name of ["background", "header", "border", "row-hover", "row-selected", "row-focus", "action", "toolbar"]) {
    assert.equal([...css.matchAll(new RegExp(`--p6-table-${name}:`, "g"))].length, 2, name);
  }
  for (const block of [":root", "\\.dark"].map(selector => [...css.matchAll(new RegExp(`${selector} \\{([^}]+)\\}`, "g"))].map(match => match[1]).join(";"))) {
    assert.ok(block);
    const states = ["hover", "selected", "focus"].map(state => block.match(new RegExp(`--p6-table-row-${state}: ([^;]+)`))?.[1]);
    assert.equal(new Set(states).size, 3);
    assert.ok(states.every(Boolean));
  }
  assert.match(read("src/app/layout.tsx"), /p6\/p6.css/);
});

test("Actions are non-sticky by default and require an explicit opt-in", () => {
  const table = read("src/components/golden/GoldenTable.tsx");
  assert.match(table, /stickyActions = false/);
  assert.match(table, /data-sticky-actions=\{stickyActions\}/);
  assert.match(read("src/components/golden/golden.css"), /\[data-sticky-actions="true"\] \{ position: sticky/);
  const legacy = read("src/app/globals.css");
  assert.doesNotMatch(legacy.match(/main table th:last-child,[\s\S]*?\}/)?.[0] ?? "", /position:\s*sticky/);
});

test("Toolbar, view toggle and icon actions reuse the validated Project engine", () => {
  assert.match(read("src/components/p6/P6TableToolbar.tsx"), /return <P6ViewSwitcher value=\{value\} onChange=\{onChange\}/);
  const view=read('src/components/p6/P6ViewSwitcher.tsx');
  for(const token of ['goldenSelectedButtonClassName','aria-pressed','ArrowLeft','ArrowRight','Home','End'])assert.ok(view.includes(token));
  assert.match(read("src/components/p6/P6TableToolbar.tsx"), /<GoldenControlRow/);
  assert.match(read("src/components/projects/ProjectVisualActions.tsx"), /<P6IconButton/);
  const icon = read("src/components/p6/P6IconButton.tsx");
  assert.match(icon, /aria-label=\{label\} title=\{tooltip\}/);
  const table = read("src/components/p6/P6DataTable.tsx");
  for (const component of ["DataExportMenu", "P6TableToolbar", "ProjectVisualActions", "P6ViewToggle", "P6Pagination"]) assert.ok(table.includes(`<${component}`));
});

test("App expansion enlarges the existing surface, supports Escape and redraw without native fullscreen", () => {
  const source = read("src/components/p6/P6FullscreenSurface.tsx");
  for (const token of ['event.key === "Escape"', 'new Event("resize")', 'document.body.style.overflow=overflow', "target.dataset.p6Expanded='app'"]) assert.ok(source.includes(token));
  assert.doesNotMatch(source, /createPortal|fetch\(|structuredClone\(|\.requestFullscreen\(|\.exitFullscreen\(/);
  assert.match(source, /Boolean\(target\?\.classList.contains/);
  assert.match(source, /setExpanded\(active\)/);
  assert.match(source, /new MutationObserver\(update\)/);
  assert.match(read("src/components/p6/P6DataTable.tsx"), /<P6FullscreenSurface surfaceRef=\{target\}/);
});

test('shared density bounds narrative rows without replacing their full business values',()=>{
 const css=read('src/components/p6/p6.css'),table=read('src/components/golden/GoldenTable.tsx');
 assert.match(css,/\[data-golden-cell-text\][^}]+-webkit-line-clamp: 2/);
 assert.match(css,/\[data-density='compact'\][^}]+-webkit-line-clamp: 1/);
 assert.match(table,/const content=item.render\?item.render\(row\):value\?\?'—'/);
 assert.match(table,/typeof content==='string'\|\|typeof content==='number'\?<span data-golden-cell-text>\{content\}<\/span>:content/);
 assert.match(table,/title=\{typeof displayValue === "string" \? displayValue : undefined\}/);
 assert.match(table,/const displayValue = item.displayValue \? item.displayValue\(row\) : value/);
 assert.doesNotMatch(table,/value\.slice\(|value\.substring\(/);
});

test('every shared client table can export its displayed dataset unless explicitly forbidden',()=>{
 const source=read('src/components/p6/P6DataTable.tsx');
 assert.match(source,/canExport && \(!exportConfig&&onExport/);
 assert.match(source,/fileName=\{exportConfig\?\.fileName\?\?defaultExportConfig.fileName\}/);
 assert.match(source,/DataExportMenu data=\{visible\} columns=\{exportColumns\}/);
 assert.match(source,/filtre et export du lot chargé/);
 assert.doesNotMatch(source,/data=\{pageRows\}/);
});

test("Table selection and keyboard sorting are accessible", () => {
  const table = read("src/components/golden/GoldenTable.tsx");
  for (const token of ["aria-sort", "aria-selected", "ArrowDown", "ArrowUp", "Home", "End"]) assert.ok(table.includes(token));
  const page = read("src/components/golden/GoldenPage.tsx");
  for (const token of ["ArrowLeft", "ArrowRight", "tabIndex={value === key ? 0 : -1}"]) assert.ok(page.includes(token));
});

test("Empty harness scenarios are explicitly local and do not mutate tenant data", () => {
  const harness = read("src/components/p6/P6GoldenHarness.tsx");
  assert.match(harness, /sans changement de tenant/);
  assert.match(harness, /état UI simulé/);
  assert.match(harness, /exportConfig=\{\{fileName: "p6-golden-catalogue"\}\}/);
});

test("Legacy RH table explicitly opts into shared contrast tokens without redesign", () => {
  assert.match(read("src/components/hr/HrDirectory.tsx"), /<table data-p6-table-theme/);
  const css = read("src/components/p6/p6.css");
  assert.match(css, /table\[data-p6-table-theme\] :is\(thead,thead th\)/);
  assert.match(css, /color: var\(--p6-table-text\)/);
  assert.match(css, /color: var\(--p6-table-header-text\)/);
});
