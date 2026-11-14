import {inspectGoldenHelpSource} from './golden-help-placement.mjs';
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";

export const goldenTargets = {
  "help-placement": ["src"],
  admin: ["src/components/admin/AdminUsersPage.tsx"],
  profile: [
    "src/components/profile/ProfileFoundationPage.tsx",
    "src/components/profile/AccountSubscriptionPage.tsx",
    "src/components/profile/UserSettingsPage.tsx",
  ],
  rh: ["src/components/hr"],
  commerce: ["src/components/commerce"],
  avv: ["src/components/avv"],
  quality: ["src/components/quality"],
  finance: ["src/components/finance"],
  documents: ["src/components/documents"],
  pilotage: ["src/components/pilotage"],
};

const parallelPrimitives = [
  /from ["']@\/components\/ui\/FoundationTable["']/,
  /from ["']@\/components\/ui\/PageModeTabs["']/,
  /from ["']@\/components\/ui\/FilterBlock["']/,
  /from ["']@\/components\/ui\/KPICard["']/,
  /function\s+(?:Admin|Profile|Local)Tabs\b/,
];

const lightLeaks = /\bbg-white\b(?![^\n]*(?:dark:bg-|dark:from-|dark:via-|dark:to-))/g;

function jsxTag(node) {
  if (ts.isJsxElement(node)) return node.openingElement.tagName.getText();
  if (ts.isJsxSelfClosingElement(node)) return node.tagName.getText();
  return undefined;
}

function renderedChildren(node) {
  return node.children.filter(child => ts.isJsxText(child) ? child.getText().trim() : !ts.isJsxExpression(child) || child.expression);
}

function jsxAttribute(node, name) {
  const opening = ts.isJsxElement(node) ? node.openingElement : node;
  return opening.attributes.properties.find(property => ts.isJsxAttribute(property) && property.name.getText() === name)?.initializer;
}

function visit(node, callback) {
  callback(node);
  ts.forEachChild(node, child => visit(child, callback));
}

function jsxClassNames(node) {
  const initializer = jsxAttribute(node, "className");
  if (!initializer) return new Set();
  const value = ts.isJsxExpression(initializer) ? initializer.expression : initializer;
  if (!value) return new Set();
  if (ts.isIdentifier(value)) return new Set([value.text]);
  if (ts.isStringLiteralLike(value)) return new Set(value.text.split(/\s+/));
  if (!ts.isTemplateExpression(value)) return new Set();
  return new Set([value.head.text, ...value.templateSpans.flatMap(span => [
    ts.isIdentifier(span.expression) ? span.expression.text : "", span.literal.text,
  ])].flatMap(text => text.split(/\s+/)));
}

function hasFullWidthSearch(node) {
  if (!node || jsxTag(node) !== "label") return false;
  const search = renderedChildren(node).find(child => jsxTag(child) === "input");
  if (!search || !jsxAttribute(search, "aria-label")) return false;
  const type = jsxAttribute(search, "type");
  if (type && (!ts.isStringLiteral(type) || type.text !== "search")) return false;
  const labelClasses = jsxClassNames(node);
  if (["inline", "inline-block", "inline-flex", "w-fit"].some(name => labelClasses.has(name))) return false;
  const inputClasses = jsxClassNames(search);
  const fillsLabel = inputClasses.has("w-full") || inputClasses.has("goldenInputClassName");
  return (labelClasses.has("block") && fillsLabel) ||
    (labelClasses.has("flex") && labelClasses.has("w-full") && (fillsLabel || inputClasses.has("flex-1")));
}

function hasColumnFilter(tree) {
  let found = false;
  visit(tree, node => {
    if (!ts.isPropertyAssignment(node) || node.name.getText() !== "headerAddon") return;
    let initializer = node.initializer;
    while (ts.isParenthesizedExpression(initializer)) initializer = initializer.expression;
    const tag = jsxTag(initializer);
    if ((tag === "GoldenColumnFilter" || tag === "P6ColumnFilter") && jsxAttribute(initializer, "onChange")) found = true;
  });
  return found;
}

function countAccountControls(filters, tree) {
  const factories = new Set();
  visit(tree, node => {
    if (!ts.isVariableDeclaration(node) || !ts.isIdentifier(node.name) || !node.initializer || !ts.isArrowFunction(node.initializer)) return;
    let body = node.initializer.body;
    while (ts.isParenthesizedExpression(body)) body = body.expression;
    const controls = jsxTag(body) === "label" ? renderedChildren(body) : [body];
    if (controls.some(child => jsxTag(child) === "select" && jsxAttribute(child, "onChange"))) factories.add(node.name.text);
  });
  return filters.filter(filter => {
    if (ts.isJsxExpression(filter) && filter.expression && ts.isCallExpression(filter.expression)) {
      const target = filter.expression.expression;
      return ts.isIdentifier(target) && factories.has(target.text);
    }
    const controls = jsxTag(filter) === "label" ? renderedChildren(filter) : [filter];
    return controls.some(child => jsxTag(child) === "select" && jsxAttribute(child, "onChange"));
  }).length;
}

export function inspectGoldenSource(source, path) {
  const errors = [...inspectGoldenHelpSource(source,path).errors];
  for (const pattern of parallelPrimitives) {
    if (pattern.test(source)) errors.push(`${path}: primitive parallèle interdite (${pattern})`);
  }
  const leaks = [...source.matchAll(lightLeaks)];
  if (leaks.length) errors.push(`${path}: ${leaks.length} surface(s) bg-white sans variante sombre sur la même ligne`);
  const header = source.match(/<GoldenHeader[^>]*actions=\{([\s\S]*?)\}\s*\/?>/);
  if (header && /Excel|DataExportMenu/.test(header[1])) errors.push(`${path}: export de table placé dans GoldenHeader`);
  if (/<Pie\b/.test(source) && !/innerRadius=/.test(source)) errors.push(`${path}: camembert plein interdit ; utiliser le donut Golden`);
  const tableCount = (source.match(/<GoldenTable\b/g) || []).length;
  const actionCount = (source.match(/<GoldenTable\b[^>]*\bactions=\{/g) || []).length;
  const exportCount = (source.match(/<DataExportMenu\b/g) || []).length;
  const visualActionCount = (source.match(/<ProjectVisualActions\b/g) || []).length;
  const account = /src\/components\/profile\//.test(path);
  const tree = tableCount || account ? ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX) : null;
  if (tableCount && actionCount < tableCount) errors.push(`${path}: table opérationnelle sans ActionMenu`);
  if (tableCount && exportCount < tableCount) errors.push(`${path}: toolbar Golden sans Exporter pour chaque table`);
  if (tableCount && visualActionCount < tableCount) errors.push(`${path}: toolbar Golden sans Copier/Agrandir pour chaque table`);
  if (tableCount && !/\bcounter=\{/.test(source)) errors.push(`${path}: compteur local Golden absent`);
  if (tableCount && !hasColumnFilter(tree)) errors.push(`${path}: filtres de colonnes Golden absents`);
  if (tableCount && !/(?:PersonCell|ProjectNumberCell|PrimaryLabelCell)\b/.test(source)) errors.push(`${path}: renderer sémantique de première colonne absent`);
  if (/src\/components\/profile\//.test(path) && /className=["'`][^"'`]*(?:h-screen|min-h-screen|max-h-screen|overflow-y-auto|overflow-auto|100vh)/.test(source)) {
    errors.push(`${path}: conteneur Account avec scroll ou hauteur de page imbriqué`);
  }
  if (account) {
    visit(tree, block => {
      if (!ts.isJsxElement(block) || jsxTag(block) !== "GoldenFilterBlock") return;
      const [search,...filters] = renderedChildren(block);
      if (!hasFullWidthSearch(search)) {
        errors.push(`${path}: GoldenFilterBlock sans recherche pleine largeur en premier contrôle`);
      }
      if (/(?:AccountSubscriptionPage|UserSettingsPage)\.tsx$/.test(path) && countAccountControls(filters, tree) < 4) {
        errors.push(`${path}: GoldenFilterBlock Account avec moins de quatre filtres réels`);
      }
    });
  }
  return errors;
}

function sourceFiles(root, target) {
  const absolute = resolve(root, target);
  if (!existsSync(absolute)) return [target];
  if (!statSync(absolute).isDirectory()) return [target];
  return readdirSync(absolute, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(?:ts|tsx)$/.test(entry.name))
    .map((entry) => resolve(entry.parentPath, entry.name))
    .map((path) => path.slice(resolve(root).length + 1).replaceAll("\\", "/"));
}

const requiredByTarget = {
  admin: [
    "GoldenHeader", "GoldenKpi", "GoldenFilterBlock", "GoldenControlRow", "GoldenTabs",
    "GoldenTable", "GoldenColumnFilter", "DataExportMenu", "ProjectVisualActions",
    "ProjectChartPanel", "GoldenAlertsShell", "Analyse décisionnelle", "ActionMenu",
  ],
  profile: ["GoldenHeader", "GoldenKpi", "GoldenFilterBlock", "AccountSectionTabs", "GoldenFormSection"],
};

export function checkGoldenConformance(targets, root = process.cwd()) {
  const errors = [];
  if (targets.some((target) => target === "admin" || target === "profile")) {
    try {
      const layout = readFileSync(resolve(root, "src/components/layout/AppShell.tsx"), "utf8");
      const globals = readFileSync(resolve(root, "src/app/globals.css"), "utf8");
      const semantics = readFileSync(resolve(root, "src/lib/projects/projectSemantics.ts"), "utf8");
      if (!/data-onepilot-scroll-shell/.test(layout) || !/className="flex min-h-screen/.test(layout) || !/data-page-content/.test(layout)) {
        errors.push("shell: PAGE_SCROLL_RECIPE naturel absent");
      }
      if (/data-onepilot-scroll-shell[^>]*(?:fixed inset-0|overflow-hidden)/.test(layout) || /data-page-(?:scroll-owner|content)[^>]*overflow-y-auto/.test(layout) || /html:has\(\[data-onepilot-scroll-shell\]\)[\s\S]{0,180}overflow:\s*hidden/.test(globals)) {
        errors.push("shell: conteneur de page persistant susceptible de conserver un scroll imbriqué après navigation");
      }
      if (!/\.dark :fullscreen[\s\S]*color-scheme:\s*dark/.test(globals) || /:fullscreen \.dark\\:bg-[\s\S]{0,180}background-color:\s*#ffffff/.test(globals)) {
        errors.push("table: EXPANDED_TABLE_DARK_RECIPE absent ou forcé en thème clair");
      }
      const cells = readFileSync(resolve(root, "src/components/golden/GoldenCells.tsx"), "utf8");
      if (!/data-golden-semantic-cell data-tone=\{semantic\.tone\}/.test(cells) || ["emerald", "amber", "rose", "sky", "slate"].some((tone) => !new RegExp(`\\.dark :fullscreen \\[data-golden-semantic-cell\\]\\[data-tone="${tone}"\\]`).test(globals))) {
        errors.push("table: cellules sémantiques non garanties en mode agrandi sombre");
      }
      if (!/active:\s*\{[^}]*tone:\s*"emerald"/.test(semantics)) {
        errors.push("table: statut actif non sémantique emerald");
      }
    } catch (error) {
      errors.push(`contrat global: lecture impossible (${error instanceof Error ? error.message : "erreur inconnue"})`);
    }
  }
  for (const target of targets) {
    if(target==='help-placement'){
      for(const file of sourceFiles(root,'src'))errors.push(...inspectGoldenHelpSource(readFileSync(resolve(root,file),'utf8'),file).errors);
      continue;
    }

    const configured = goldenTargets[target];
    if (!configured) { errors.push(`Cible inconnue : ${target}`); continue; }
    const files = configured.flatMap((path) => sourceFiles(root, path));
    const sources = [];
    for (const path of files) {
      try {
        const source = readFileSync(resolve(root, path), "utf8");
        sources.push(source);
        errors.push(...inspectGoldenSource(source, path));
      } catch (error) {
        errors.push(`${path}: lecture impossible (${error instanceof Error ? error.message : "erreur inconnue"})`);
      }
    }
    const aggregate = sources.join("\n");
    for (const token of requiredByTarget[target] || []) {
      if (!aggregate.includes(token)) errors.push(`${target}: primitive ou bloc requis absent (${token})`);
    }
    if (target === "profile" && !/ref=\{tableRef\}><GoldenBlock[\s\S]*ProjectVisualActions targetRef=\{tableRef\}/.test(aggregate)) {
      errors.push("profile: table agrandie sans bloc/header Golden complet");
    }
  }
  return errors;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const targets = process.argv.slice(2);
  const selected = targets.length ? targets : ["admin", "profile"];
  const errors = checkGoldenConformance(selected);
  if (errors.length) {
    console.error(`GOLDEN_CONFORMANCE_FAIL\n${errors.map((error) => `- ${error}`).join("\n")}`);
    process.exitCode = 1;
  } else {
    console.log(selected.length===1&&selected[0]==="help-placement"?"GOLDEN_HELP_SOURCE_CONTRACT_PASS_BROWSER_REQUIRED":`GOLDEN_CONFORMANCE_PASS ${selected.join(",")}`);
  }
}
