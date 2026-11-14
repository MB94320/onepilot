import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {p6TopDrawer,p6OverlayPortalRoot} from '../../src/lib/p6-ui/overlayStack.ts';
import {getP6SurfaceCopy} from '../../src/lib/p6-ui/surfaceCopy.ts';
import {p6Typography} from '../../src/lib/p6-ui/typography.ts';
test('child drawer remains active even if its parent portal is inserted later',()=>{
 const parent={dataset:{p6DrawerDepth:'1'}},child={dataset:{p6DrawerDepth:'2'}},selector={dataset:{p6DrawerDepth:'3'}};
 assert.equal(p6TopDrawer([child,parent]),child);assert.equal(p6TopDrawer([selector,child,parent]),selector);
 assert.equal(p6TopDrawer([parent,child]),child);
});
test('same-depth siblings use the latest portal and empty stack has no active drawer',()=>{
 const first={dataset:{p6DrawerDepth:'1'}},last={dataset:{p6DrawerDepth:'1'}};
 assert.equal(p6TopDrawer([first,last]),last);assert.equal(p6TopDrawer([]),undefined);
});
test('nested overlays use the real native or fallback fullscreen surface, then body',()=>{
 const native={},fallback={},body={};
 const doc={fullscreenElement:native,querySelector:()=>fallback,body} as unknown as Document;
 assert.equal(p6OverlayPortalRoot(doc),native);
 Object.assign(doc,{fullscreenElement:null});assert.equal(p6OverlayPortalRoot(doc),fallback);
 Object.assign(doc,{querySelector:()=>null});assert.equal(p6OverlayPortalRoot(doc),body);
});

type DrawerProps = { title: string; onClose: () => void; children?: React.ReactNode };
const require = createRequire(import.meta.url);
const source = readFileSync(new URL('../../src/components/golden/GoldenPage.tsx', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
 compilerOptions: {module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022},
}).outputText;

function loadDrawer(
 doc?: object,
 overrides: Record<string, unknown> = {},
 requestFrame?: (callback: () => void) => number,
 cancelFrame?: (id: number) => void,
) {
 const dependencies: Record<string, unknown> = {
  './golden.css': {},
  '@/components/p6/p6SelectorLanguage': {useP6SelectorLanguage: () => 'EN'},
  '@/lib/p6-ui/surfaceCopy': {getP6SurfaceCopy},
  '@/lib/p6-ui/typography': {p6Typography},
  '@/lib/p6-ui/overlayStack': {p6TopDrawer, p6OverlayPortalRoot},
  '@/components/p6/P6PageFilterContext': {P6PageFilterProvider: React.Fragment},
  '@/components/p6/P6DrawerLayout': {P6DrawerFooterContext: React.createContext(null)},
  '@/components/p6/P6ListViewport': {},
  '@/components/p6/P6ViewSwitcher': {},
  '@/components/ui/Modal': () => null,
  '@/lib/p6-ui/namedFilterNodes': {},
  ...overrides,
 };
 const exports: Record<string, unknown> = {};
 new Function('require', 'exports', 'document', 'requestAnimationFrame', 'cancelAnimationFrame', compiled)(
  (name: string) => Object.hasOwn(dependencies, name) ? dependencies[name] : require(name),
  exports, doc, requestFrame, cancelFrame,
 );
 return exports.GoldenDrawer as (props: DrawerProps) => React.ReactNode;
}

test('an initially selected drawer produces identical server and first client markup', () => {
 let portalCalls = 0;
 const overrides = {'react-dom': {createPortal(child: React.ReactNode) { portalCalls++; return child; }}};
 const ServerDrawer = loadDrawer(undefined, overrides);
 const FirstClientDrawer = loadDrawer({body: {}, querySelector: () => null}, overrides);
 const props = {title: 'Initially selected record', onClose: () => {}};
 const render = (Drawer: typeof ServerDrawer) => renderToStaticMarkup(
  React.createElement('main', null, 'Register', React.createElement(Drawer, props)),
 );
 assert.equal(render(FirstClientDrawer), render(ServerDrawer));
 assert.equal(portalCalls, 0);
});

test('a drawer resolves its parent after the first commit, then owns focus, scroll and Escape', () => {
 type Cleanup = () => void;
 type Effect = () => void | Cleanup;
 type Listener = (event: {key: string; preventDefault: () => void}) => void;
 const states: unknown[] = [];
 const refs: {current: unknown}[] = [];
 const portalTargets: unknown[] = [];
 const effects: Effect[] = [];
 const listeners = new Set<Listener>();
 const frames = new Map<number, () => void>();
 let nextFrame = 0;
 let stateIndex = 0;
 let refIndex = 0;
 let closed = 0;
 const body = {style: {overflow: 'auto'}};
 const trigger = {focus() { doc.activeElement = trigger; }};
 const panel = {
  dataset: {p6DrawerDepth: '1'},
  focus() { doc.activeElement = panel; },
  contains: (target: unknown) => target === panel,
  closest: () => panel,
  querySelectorAll: () => [],
 };
 const doc = {
  body, fullscreenElement: null as object | null, activeElement: trigger,
  querySelector: () => null, querySelectorAll: () => [panel],
  addEventListener(_name: string, listener: Listener) { listeners.add(listener); },
  removeEventListener(_name: string, listener: Listener) { listeners.delete(listener); },
 };
 const Drawer = loadDrawer(doc, {
  react: {
   ...React,
   useState(initial: unknown) {
    const index = stateIndex++;
    if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial;
    return [states[index], (next: unknown) => {
     states[index] = typeof next === 'function' ? next(states[index]) : next;
    }];
   },
   useRef(initial: unknown) { return refs[refIndex++] ??= {current: initial}; },
   useContext: () => 0,
   useCallback: (callback: () => void) => callback,
   useEffect: (effect: Effect) => { effects.push(effect); },
  },
  'react-dom': {
   createPortal(child: React.ReactElement<{children: React.ReactElement<{ref: {current: unknown}}> }>, target: object) {
    portalTargets.push(target);
    child.props.children.props.ref.current = panel;
    return child;
   },
  },
 }, callback => {
  const id = ++nextFrame;
  frames.set(id, callback);
  return id;
 }, id => { frames.delete(id); });
 function render() {
  stateIndex = 0;
  refIndex = 0;
  effects.length = 0;
  return Drawer({title: 'Initially selected record', onClose: () => { closed++; }});
 }
 const flush = () => effects.map(effect => effect()).filter((cleanup): cleanup is Cleanup => typeof cleanup === 'function');

 assert.equal(render(), null);
 const firstCleanups = flush();
 assert.deepEqual(portalTargets, []);
 assert.equal(doc.activeElement, trigger);
 assert.equal(body.style.overflow, 'auto');
 assert.equal(listeners.size, 0);
 assert.equal(frames.size, 1);
 for (const dispose of firstCleanups) dispose();
 assert.equal(frames.size, 0, 'A cancelled mount cannot place its drawer');
 assert.equal(render(), null);
 flush();
 assert.equal(frames.size, 1);
 for (const [id, measure] of frames) {
  frames.delete(id);
  measure();
 }

 assert.notEqual(render(), null);
 const cleanup = flush();
 assert.deepEqual(portalTargets, [body]);
 assert.equal(doc.activeElement, panel);
 assert.equal(body.style.overflow, 'hidden');
 assert.equal(listeners.size, 1);
 for (const listener of listeners) listener({key: 'Escape', preventDefault() {}});
 assert.equal(closed, 1);
 for (const dispose of cleanup) dispose();
 assert.equal(doc.activeElement, trigger);
 assert.equal(body.style.overflow, 'auto');
 assert.equal(listeners.size, 0);

 doc.fullscreenElement = {};
 assert.notEqual(render(), null);
 for (const dispose of flush()) dispose();
 assert.equal(portalTargets.at(-1), body);
});
