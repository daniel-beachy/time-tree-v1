// Checks the terrain reprojection against d3's own Equal Earth, which draws everything else on the map.
//   node scripts/human/test-relief.mjs
import assert from 'node:assert/strict';
import { geoEqualEarth, geoPath } from 'd3';
import { ASPECT, halve, rowAt, tint, toEqualEarth } from '../../src/human/map/reliefMath.ts';

const W = 1000;
const proj = geoEqualEarth().fitWidth(W, { type: 'Sphere' });
const [[x0, y0], [x1, y1]] = geoPath(proj).bounds({ type: 'Sphere' });
assert.ok(Math.abs((x1 - x0) / (y1 - y0) - ASPECT) < 0.002, 'same shape as the globe outline');

let worst = 0;
for (let j = 0; j <= 20; j++) {
  const v = 0.01 + (0.98 * j) / 20, { lat, lonLeft } = rowAt(v);
  for (const u of [0.1, 0.3, 0.5, 0.75, 0.9]) {
    const lon = lonLeft * (1 - 2 * u);
    if (Math.abs(lon) > 180) continue;
    const [px, py] = proj([lon, lat]);
    worst = Math.max(worst, Math.hypot(px - (x0 + u * (x1 - x0)), py - (y0 + v * (y1 - y0))));
  }
}
assert.ok(worst < 0.5, `a place lands within half a pixel of where d3 puts it (worst ${worst.toFixed(3)})`);

// A dark spot at a known place, on the plain map and on one turned to the Pacific.
const sw = 1440, sh = 720, src = new Uint8Array(sw * sh).fill(206);
const spot = [87, 28]; // the Himalaya
for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) src[(Math.round((90 - spot[1]) * 4) + dy) * sw + Math.round((spot[0] + 180) * 4) + dx] = 0;
for (const lon0 of [0, -160, 165]) {
  const out = toEqualEarth(src, sw, sh, lon0, W);
  let sx = 0, sy = 0, n = 0;
  for (let i = 0; i < out.data.length; i++) if (out.data[i] < 100) { sx += (i % W) + 0.5; sy += Math.floor(i / W) + 0.5; n++; }
  const [px, py] = geoEqualEarth().rotate([-lon0, 0]).fitWidth(W, { type: 'Sphere' })(spot);
  assert.ok(n > 0 && Math.hypot(sx / n - px, sy / n - (py - y0)) < 1.5, `spot in place with ${lon0}° in the middle`);
}
assert.deepEqual([...halve({ data: new Uint8Array([10, 20, 30, 40]), w: 2, h: 2 }).data], [25]);
const t = tint(new Uint8Array([206, 100, 240]), 1);
assert.equal(t[3], 0, 'flat ground and sea stay clear');
assert.ok(t[7] > 60 && t[4] < 60, 'shadow is dark'); assert.ok(t[11] > 40 && t[8] > 200, 'light is pale');
console.log(`Terrain reprojection OK (worst error ${worst.toFixed(3)} px at ${W} px wide)`);
