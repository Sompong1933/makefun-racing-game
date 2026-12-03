// The mountain-pass circuit: a closed Catmull-Rom spline through 14 control
// points, resampled to exactly 480 evenly spaced samples (~2,504 px a lap).
// Sample 0 is the start/finish line and the cars run west along the bottom
// straight from there, so heading[0] is ~PI.

import { TRACK_POINTS, TRACK_HALF_WIDTH } from './config.js';

const COUNT = 480;

// Catmull-Rom interpolation of one segment (p1 -> p2, with p0/p3 neighbours).
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    2 * p1
    + (-p0 + p2) * t
    + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
    + (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

function buildTrack() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  // Dense sampling of the spline first.
  const dense = [];
  const per = 64;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < per; k++) {
      const t = k / per;
      dense.push([catmull(p0[0], p1[0], p2[0], p3[0], t), catmull(p0[1], p1[1], p2[1], p3[1], t)]);
    }
  }
  // Cumulative length of the dense polyline.
  const cum = [0];
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1];
    const b = dense[i % dense.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[dense.length];
  const spacing = total / COUNT;
  // Walk the dense polyline and drop 480 evenly spaced samples.
  const xs = new Array(COUNT);
  const ys = new Array(COUNT);
  let seg = 0;
  for (let s = 0; s < COUNT; s++) {
    const d = s * spacing;
    while (seg < dense.length - 1 && cum[seg + 1] < d) seg++;
    const a = dense[seg];
    const b = dense[(seg + 1) % dense.length];
    const segLen = cum[seg + 1] - cum[seg] || 1;
    const f = (d - cum[seg]) / segLen;
    xs[s] = a[0] + (b[0] - a[0]) * f;
    ys[s] = a[1] + (b[1] - a[1]) * f;
  }
  // Per-sample headings from neighbours, and cumulative distances.
  const headings = new Array(COUNT);
  for (let s = 0; s < COUNT; s++) {
    const px = xs[(s + 1) % COUNT] - xs[(s - 1 + COUNT) % COUNT];
    const py = ys[(s + 1) % COUNT] - ys[(s - 1 + COUNT) % COUNT];
    headings[s] = Math.atan2(py, px);
  }
  const distance = new Array(COUNT);
  for (let s = 0; s < COUNT; s++) distance[s] = s * spacing;
  return { xs, ys, headings, distance, length: total, spacing };
}

const built = buildTrack();

export const TRACK = {
  count: COUNT,
  length: built.length,
  spacing: built.spacing,
  halfWidth: TRACK_HALF_WIDTH,
  xs: built.xs,
  ys: built.ys,
  heading: built.headings,

  distanceAt(index) {
    const i = ((index % COUNT) + COUNT) % COUNT;
    return built.distance[i];
  },

  // The point at `d` px along the lap; negative and over-long distances wrap.
  pointAt(d) {
    let wrapped = d % built.length;
    if (wrapped < 0) wrapped += built.length;
    const f = wrapped / built.spacing;
    const i0 = Math.floor(f) % COUNT;
    const i1 = (i0 + 1) % COUNT;
    const t = f - Math.floor(f);
    return {
      x: built.xs[i0] + (built.xs[i1] - built.xs[i0]) * t,
      y: built.ys[i0] + (built.ys[i1] - built.ys[i0]) * t,
      heading: built.headings[i0],
      index: i0,
    };
  },

  // Nearest sample to (x, y), searching ONLY +/-6 samples around `hint`.
  // A wider window lets a car cutting the hairpin infield teleport forward
  // along the lap, so the window stays narrow on purpose.
  nearestSample(x, y, hint) {
    const h = ((hint % COUNT) + COUNT) % COUNT;
    let best = h;
    let bestD2 = Infinity;
    for (let k = -6; k <= 6; k++) {
      const i = (h + k + COUNT) % COUNT;
      const dx = built.xs[i] - x;
      const dy = built.ys[i] - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    return { index: best, dist: Math.sqrt(bestD2) };
  },
};
