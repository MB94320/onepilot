/* Deterministic alpha-only derivation. No RGB edits, resize, crop or generation. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { createRequire } = require('node:module');
const repo = process.argv[2];
const output = process.argv[3];
if (!repo || !output) throw new Error('Usage: node script repo output-directory');
const sharp = createRequire(path.join(repo, 'package.json'))('sharp');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex').toUpperCase();
const expected = {
  light: 'B32E6A77D42AC001F52D04DA99D72AC3175510D2DEA45315A85299BBE73FAA21',
  dark: '401465486AA503D4A606C549A74CE442B765755226E2AA38114000EBCB25C10D',
};
async function derive(theme) {
  const source = path.join(repo, 'public/brand/p6one-saas', `logo-saas-${theme}.png`);
  const bytes = fs.readFileSync(source);
  if (sha(bytes) !== expected[theme]) throw new Error('Official source SHA mismatch');
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const edges = [];
  for (let x = 0; x < w; x++) edges.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) edges.push(y * w, y * w + w - 1);
  const bg = [0, 1, 2].map(c => edges.map(p => data[p * 4 + c]).sort((a,b) => a-b)[Math.floor(edges.length / 2)]);
  const distance = p => Math.max(...bg.map((v,c) => Math.abs(data[p * 4 + c] - v)));
  const deviations = edges.map(distance).sort((a,b) => a-b);
  const tolerance = Math.max(theme === 'light' ? 12 : 8, deviations[Math.floor(deviations.length * .99)] + 4);
  const mask = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0, tail = 0;
  function visit(p) {
    if (!mask[p] && distance(p) <= tolerance) { mask[p] = 1; queue[tail++] = p; }
  }
  edges.forEach(visit);
  while (head < tail) {
    const p = queue[head++], x = p % w;
    if (x) visit(p - 1);
    if (x < w - 1) visit(p + 1);
    if (p >= w) visit(p - w);
    if (p < w * (h - 1)) visit(p + w);
  }
  const derived = Buffer.from(data);
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let p = 0; p < mask.length; p++) {
    if (mask[p]) derived[p * 4 + 3] = 0;
    else { const x = p % w, y = Math.floor(p / w); minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  }
  const png = await sharp(derived, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
  const verified = await sharp(png).ensureAlpha().raw().toBuffer();
  for (let p = 0; p < mask.length; p++) {
    for (let c = 0; c < 3; c++) if (verified[p * 4 + c] !== data[p * 4 + c]) throw new Error('RGB changed');
    if (!mask[p] && verified[p * 4 + 3] !== data[p * 4 + 3]) throw new Error('Non-connected alpha changed');
  }
  const corners = [0, w - 1, w * (h - 1), w * h - 1].map(p => verified[p * 4 + 3]);
  if (corners.some(alpha => alpha !== 0) || maxX < minX) throw new Error('Invalid alpha/bounds');
  if (sha(fs.readFileSync(source)) !== expected[theme]) throw new Error('Source modified');
  fs.mkdirSync(output, { recursive: true });
  const filename = `logo-saas-${theme}-transparent.png`;
  fs.writeFileSync(path.join(output, filename), png);
  return { theme, filename, sourceSha: expected[theme], derivedSha: sha(png), width: w, height: h, background: bg, tolerance, removedPixels: tail, corners, bounds: [minX,minY,maxX,maxY], rgbUnchanged: true, disconnectedPixelsUnchanged: true, alpha: true };
}
(async () => {
  const results = await Promise.all(['light', 'dark'].map(derive));
  fs.writeFileSync(path.join(output, 'logo-alpha-proof.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
})().catch(() => { console.error('Alpha derivation failed; no source mutation performed.'); process.exitCode = 1; });
