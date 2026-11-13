// Mechanical preparation of public geographic assets, never tenant data.
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve, relative } from 'node:path';
import countries from 'world-countries';

const source = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson';
const root = resolve('public/p6-geography/admin1');
if (relative(resolve('public'), root).startsWith('..')) throw new Error('Invalid asset directory');
const response = await fetch(source);
if (!response.ok) throw new Error(`Public asset unavailable: ${response.status}`);
const bytes = Buffer.from(await response.arrayBuffer());
const dataset = JSON.parse(bytes.toString('utf8'));
if (dataset.type !== 'FeatureCollection' || dataset.features.length < 4000) throw new Error('Unexpected geographic source');
const byAlpha2 = new Map(countries.map(country => [country.cca2, country.cca3]));
const collections = new Map();
let excluded = 0;
for (const feature of dataset.features) {
  const p = feature.properties;
  const alpha3 = byAlpha2.get(p.iso_a2);
  const code = p.iso_3166_2;
  // France deliberately retains the validated modern IGN/INSEE regions.
  if (alpha3 === 'FRA') continue;
  if (!alpha3 || !/^[A-Z]{2}-[A-Z0-9]+$/.test(code ?? '') || !code.startsWith(`${p.iso_a2}-`) || !['Polygon', 'MultiPolygon'].includes(feature.geometry?.type)) { excluded++; continue; }
  const features = collections.get(alpha3) ?? [];
  // Preserve geometry and source identity; do not invent regional codes.
  features.push({ type: 'Feature', properties: { code, nom: p.name_fr || p.name, source_id: p.adm1_code, country: alpha3 }, geometry: feature.geometry });
  collections.set(alpha3, features);
}
await mkdir(root, { recursive: true });
const manifest = { source, source_sha256: createHash('sha256').update(bytes).digest('hex'), license: 'Public domain', source_features: dataset.features.length, excluded_without_verified_iso: excluded, countries: {} };
for (const [alpha3, features] of [...collections].sort()) {
  const content = JSON.stringify({ type: 'FeatureCollection', features });
  const path = resolve(root, `${alpha3}.json`);
  if (relative(root, path).startsWith('..')) throw new Error('Invalid country path');
  await writeFile(path, content);
  const saved = await readFile(path);
  manifest.countries[alpha3] = { regions: new Set(features.map(feature => feature.properties.code)).size, features: features.length, bytes: saved.length, sha256: createHash('sha256').update(saved).digest('hex') };
}
await writeFile(resolve(root, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(JSON.stringify({ countries: collections.size, excluded, source_sha256: manifest.source_sha256, total_bytes: Object.values(manifest.countries).reduce((sum, country) => sum + country.bytes, 0), largest: Object.entries(manifest.countries).sort((a, b) => b[1].bytes - a[1].bytes).slice(0, 3) }));
