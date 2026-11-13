import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('shared APP_EXPANDED closes with Escape and returns focus without native fullscreen',()=>{
  const source=readFileSync('src/components/p6/P6FullscreenSurface.tsx','utf8');
  assert.match(source,/target\?\.classList.contains\('project-visual-expanded'\)/);
  assert.match(source,/event.key === "Escape"/);
  assert.doesNotMatch(source,/requestFullscreen\(|exitFullscreen\(/);
  assert.match(source,/returnFocus.current\?\.isConnected/);
  assert.match(source,/returnFocus.current.focus\(\)/);
});
test('chart copies preserve real legend colours and the rendered surface theme',()=>{
  const source=readFileSync('src/components/projects/ProjectVisualActions.tsx','utf8');
  const svgSource=source.slice(source.indexOf('async function svgFallback'),source.indexOf('async function renderTarget'));
  assert.match(svgSource,/getComputedStyle\(icon\)/);
  assert.match(svgSource,/result.context.fillStyle = legend.color/);
  assert.match(svgSource,/surfaceStyle.backgroundColor/);
  assert.match(svgSource,/result.context.fillText\(legend.text/);
  assert.doesNotMatch(svgSource,/fillStyle = "#6366f1"/);
});
