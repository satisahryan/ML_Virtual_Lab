/* Machine Learning Virtual Lab — numerics, datasets and helpers (no dependencies)
 * Browser: window.ML   ·   Node: require('./ml.js')
 */
(function (root) {
  'use strict';
  function linspace(a, b, n) { const r = new Array(n); for (let i = 0; i < n; i++) r[i] = n === 1 ? a : a + (b - a) * i / (n - 1); return r; }
  const sum = (a) => a.reduce((s, v) => s + v, 0);
  const mean = (a) => sum(a) / a.length;
  const variance = (a, ddof) => { const m = mean(a); return sum(a.map((v) => (v - m) * (v - m))) / (a.length - (ddof || 0)); };
  const sigmoid = (z) => 1 / (1 + Math.exp(-z));
  const log2 = (x) => Math.log(x) / Math.LN2;

  // ---- seeded RNG (mulberry32) ----
  function RNG(seed) {
    let s = (seed >>> 0) || 1;
    const u = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    let spare = null;
    const normal = () => {
      if (spare !== null) { const v = spare; spare = null; return v; }
      let a, b, r; do { a = 2 * u() - 1; b = 2 * u() - 1; r = a * a + b * b; } while (r >= 1 || r === 0);
      const f = Math.sqrt(-2 * Math.log(r) / r); spare = b * f; return a * f;
    };
    const int = (n) => Math.floor(u() * n);
    const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = int(i + 1); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
    return { uniform: u, normal, int, shuffle };
  }

  // ---- small dense linear algebra ----
  function solve(A, b) { // Gaussian elimination with partial pivoting; A n×n, b n
    const n = b.length, M = A.map((r, i) => r.concat([b[i]]));
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      const t = M[c]; M[c] = M[p]; M[p] = t;
      const d = M[c][c]; if (Math.abs(d) < 1e-14) M[c][c] = 1e-14;
      for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
    }
    return M.map((r, i) => r[n] / r[i]);
  }
  function inv2(S) { const d = S[0][0] * S[1][1] - S[0][1] * S[1][0]; return [[S[1][1] / d, -S[0][1] / d], [-S[1][0] / d, S[0][0] / d]]; }
  const det2 = (S) => S[0][0] * S[1][1] - S[0][1] * S[1][0];
  // symmetric eigen-decomposition (Jacobi). returns {values (desc), vectors (columns as arrays)}
  function eigSym(A) {
    const n = A.length, a = A.map((r) => r.slice()), V = a.map((_, i) => a.map((__, j) => (i === j ? 1 : 0)));
    for (let sweep = 0; sweep < 100; sweep++) {
      let off = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += a[i][j] * a[i][j];
      if (off < 1e-22) break;
      for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
        if (Math.abs(a[p][q]) < 1e-300) continue;
        const th = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (let k = 0; k < n; k++) { const akp = a[k][p], akq = a[k][q]; a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq; }
        for (let k = 0; k < n; k++) { const apk = a[p][k], aqk = a[q][k]; a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk; }
        for (let k = 0; k < n; k++) { const vkp = V[k][p], vkq = V[k][q]; V[k][p] = c * vkp - s * vkq; V[k][q] = s * vkp + c * vkq; }
      }
    }
    const idx = a.map((_, i) => i).sort((i, j) => a[j][j] - a[i][i]);
    return { values: idx.map((i) => a[i][i]), vectors: idx.map((i) => V.map((r) => r[i])) };
  }
  function covMatrix(X, ddof) { // X: array of points (arrays)
    const n = X.length, d = X[0].length, m = new Array(d).fill(0);
    X.forEach((x) => x.forEach((v, j) => (m[j] += v / n)));
    const S = m.map(() => new Array(d).fill(0));
    X.forEach((x) => { for (let i = 0; i < d; i++) for (let j = 0; j < d; j++) S[i][j] += (x[i] - m[i]) * (x[j] - m[j]); });
    const den = n - (ddof === undefined ? 1 : ddof);
    return { mean: m, cov: S.map((r) => r.map((v) => v / den)) };
  }
  const normPdf = (x, m, s) => Math.exp(-0.5 * Math.pow((x - m) / s, 2)) / (s * Math.sqrt(2 * Math.PI));
  function normCdf(x) { // Abramowitz-Stegun 7.1.26 via erf
    const z = Math.abs(x) / Math.SQRT2, t = 1 / (1 + 0.3275911 * z);
    const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
    return x >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
  }
  function mvnPdf2(x, m, S) { const Si = inv2(S), dx = [x[0] - m[0], x[1] - m[1]], q = dx[0] * (Si[0][0] * dx[0] + Si[0][1] * dx[1]) + dx[1] * (Si[1][0] * dx[0] + Si[1][1] * dx[1]); return Math.exp(-0.5 * q) / (2 * Math.PI * Math.sqrt(det2(S))); }
  function mahal2(x, m, S) { const Si = inv2(S), dx = [x[0] - m[0], x[1] - m[1]]; return Math.sqrt(dx[0] * (Si[0][0] * dx[0] + Si[0][1] * dx[1]) + dx[1] * (Si[1][0] * dx[0] + Si[1][1] * dx[1])); }
  const covFrom = (s1, s2, rho) => [[s1 * s1, rho * s1 * s2], [rho * s1 * s2, s2 * s2]];
  // ellipse points for covariance S at Mahalanobis radius r
  function ellipse(m, S, r, n) {
    const e = eigSym(S), a = Math.sqrt(Math.max(e.values[0], 0)) * r, b = Math.sqrt(Math.max(e.values[1], 0)) * r, v = e.vectors[0];
    const xs = [], ys = []; for (let i = 0; i <= (n || 72); i++) { const t = 2 * Math.PI * i / (n || 72), c = a * Math.cos(t), s = b * Math.sin(t); xs.push(m[0] + c * v[0] - s * v[1]); ys.push(m[1] + c * v[1] + s * v[0]); }
    return { x: xs, y: ys };
  }

  // ---- 2-D toy datasets: returns {X:[[x,y]], y:[label]} ----
  function dataset(kind, n, noise, rng, opt) {
    const X = [], y = []; opt = opt || {};
    const add = (a, b, c) => { X.push([a + noise * rng.normal(), b + noise * rng.normal()]); y.push(c); };
    if (kind === 'blobs') {
      const K = opt.k || 3, cs = opt.centers || Array.from({ length: K }, (_, k) => [3 * Math.cos(2 * Math.PI * k / K + 0.4), 3 * Math.sin(2 * Math.PI * k / K + 0.4)]);
      for (let i = 0; i < n; i++) { const k = i % cs.length; add(cs[k][0], cs[k][1], k); }
    } else if (kind === 'linear') {
      for (let i = 0; i < n; i++) { const c = i % 2; add(c ? 1.6 : -1.6, c ? 1.0 : -1.0, c); }
    } else if (kind === 'moons') {
      for (let i = 0; i < n; i++) { const c = i % 2, t = Math.PI * rng.uniform(); add(c ? 1 - Math.cos(t) : Math.cos(t), c ? 0.5 - Math.sin(t) : Math.sin(t), c); }
      X.forEach((p) => { p[0] = 2 * (p[0] - 0.5); p[1] = 2 * (p[1] - 0.25); });
    } else if (kind === 'circles') {
      for (let i = 0; i < n; i++) { const c = i % 2, t = 2 * Math.PI * rng.uniform(), r = c ? 1.0 : 2.4; add(r * Math.cos(t), r * Math.sin(t), c); }
    } else if (kind === 'xor') {
      for (let i = 0; i < n; i++) { const a = rng.uniform() * 4 - 2, b = rng.uniform() * 4 - 2; add(a, b, (a > 0) !== (b > 0) ? 1 : 0); }
    } else if (kind === 'spiral') {
      for (let i = 0; i < n; i++) { const c = i % 2, t = 0.5 + 3.2 * (i / n), r = 0.75 * t; add((c ? 1 : -1) * r * Math.cos(t * 1.9), (c ? 1 : -1) * r * Math.sin(t * 1.9), c); }
    }
    return { X, y };
  }
  const CLS = ['#1f6feb', '#e8590c', '#2f9e44', '#c2255c', '#7048e8', '#0c8599', '#e67700', '#495057'];
  const CLS_RGB = CLS.map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
  const light = (c, a) => c.map((v) => Math.round(255 - (255 - v) * a));
  // decision-region image: f(x,y) returns class index or array of probabilities
  function regions(f, xlim, ylim, nx, ny, K) {
    nx = nx || 120; ny = ny || 90; const rgb = [];
    for (let j = 0; j < ny; j++) {
      const row = [], yy = ylim[0] + (ylim[1] - ylim[0]) * (j + 0.5) / ny;
      for (let i = 0; i < nx; i++) {
        const xx = xlim[0] + (xlim[1] - xlim[0]) * (i + 0.5) / nx, r = f(xx, yy);
        if (Array.isArray(r)) { let c = [0, 0, 0]; let best = 0; r.forEach((p, k) => { if (p > r[best]) best = k; }); const conf = r[best]; c = light(CLS_RGB[best % 8], 0.18 + 0.32 * Math.max(0, (conf - 1 / (K || r.length)) / (1 - 1 / (K || r.length)))); row.push(c); }
        else row.push(light(CLS_RGB[r % 8], 0.32));
      }
      rgb.push(row);
    }
    return { type: 'heatmap', x0: xlim[0], x1: xlim[1], y0: ylim[0], y1: ylim[1], rgb, smooth: true };
  }
  function scatterByClass(X, y, opts) {
    opts = opts || {}; const K = Math.max(...y) + 1, out = [];
    for (let k = 0; k < K; k++) {
      const idx = y.map((c, i) => (c === k ? i : -1)).filter((i) => i >= 0);
      out.push({ type: 'scatter', x: idx.map((i) => X[i][0]), y: idx.map((i) => X[i][1]), color: CLS[k % 8], size: opts.size || 3.2, marker: opts.marker, label: opts.labels ? opts.labels[k] : 'class ' + (k + 1) });
    }
    return out;
  }
  function bounds(X, pad) { pad = pad === undefined ? 0.6 : pad; const xs = X.map((p) => p[0]), ys = X.map((p) => p[1]); return { x: [Math.min(...xs) - pad, Math.max(...xs) + pad], y: [Math.min(...ys) - pad, Math.max(...ys) + pad] }; }
  function split(X, y, frac, rng) { const idx = rng.shuffle(X.map((_, i) => i)), nt = Math.round(X.length * frac); const tr = idx.slice(0, nt), te = idx.slice(nt); return { Xtr: tr.map((i) => X[i]), ytr: tr.map((i) => y[i]), Xte: te.map((i) => X[i]), yte: te.map((i) => y[i]) }; }
  const accuracy = (pred, y) => pred.filter((p, i) => p === y[i]).length / y.length;
  // parse "x y" or "x,y" lines (or a flat list) into numbers
  function parseNums(txt) { return (txt || '').split(/[\s,;]+/).map(Number).filter((v) => isFinite(v)); }
  function parsePoints(txt, dim) { const a = parseNums(txt), d = dim || 2, P = []; for (let i = 0; i + d - 1 < a.length; i += d) P.push(a.slice(i, i + d)); return P; }
  const fx = (v, d) => (Math.abs(v) >= 1e5 || (Math.abs(v) < 1e-3 && v !== 0) ? v.toExponential(3) : (+v).toFixed(d === undefined ? 4 : d));

  const ML = { linspace, sum, mean, variance, sigmoid, log2, RNG, solve, inv2, det2, eigSym, covMatrix, normPdf, normCdf, mvnPdf2, mahal2, covFrom, ellipse, dataset, CLS, CLS_RGB, light, regions, scatterByClass, bounds, split, accuracy, parseNums, parsePoints, fx };
  root.ML = ML;
  root.DSP = root.DSP || { RNG };
  if (typeof module !== 'undefined' && module.exports) module.exports = ML;
})(typeof window !== 'undefined' ? window : globalThis);
