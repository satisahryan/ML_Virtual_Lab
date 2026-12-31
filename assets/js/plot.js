/* Machine Learning Virtual Lab — lightweight canvas plotting (no dependencies)
 * const p = new Plot(el, {title, xlabel, ylabel, logx, logy, equal, aspect, legend:'tr'|'tl'|'br'|'bl'|false});
 * p.draw({series:[...], xlim:[a,b], ylim:[a,b]});
 * series: {type:'line'|'scatter'|'stem'|'bar'|'hline'|'vline'|'rect'|'text'|'heatmap', ...}
 */
(function (root) {
  'use strict';
  const PALETTE = ['#1f6feb', '#e8590c', '#2f9e44', '#c2255c', '#7048e8', '#0c8599', '#e67700', '#495057'];
  const FONT = '12px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

  function niceStep(span, target) {
    const raw = span / Math.max(target, 1), mag = Math.pow(10, Math.floor(Math.log10(raw))), r = raw / mag;
    return (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * mag;
  }
  function fmtTick(v, step) {
    if (Math.abs(v) < step * 1e-6) return '0';
    const a = Math.abs(v);
    if (a >= 1e5 || a < 1e-3) return v.toExponential(0).replace('e+', 'e');
    const d = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
    return v.toFixed(Math.min(d, 4));
  }
  // viridis-like colormap
  const CMAP = [[68, 1, 84], [72, 40, 120], [62, 74, 137], [49, 104, 142], [38, 130, 142], [31, 158, 137], [53, 183, 121], [110, 206, 88], [181, 222, 43], [253, 231, 37]];
  function cmap(t) {
    t = Math.max(0, Math.min(1, t)) * (CMAP.length - 1);
    const i = Math.min(Math.floor(t), CMAP.length - 2), f = t - i, a = CMAP[i], b = CMAP[i + 1];
    return [a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1]), a[2] + f * (b[2] - a[2])];
  }

  function Plot(el, opts) {
    this.opts = Object.assign({ aspect: 0.62, legend: 'tr' }, opts || {});
    this.wrap = document.createElement('div');
    this.wrap.className = 'plot';
    if (this.opts.title) {
      const h = document.createElement('div'); h.className = 'plot-title';
      this.titleEl = document.createElement('span'); this.titleEl.textContent = this.opts.title; h.appendChild(this.titleEl);
      const btn = document.createElement('button'); btn.className = 'plot-dl'; btn.title = 'Download PNG'; btn.textContent = '⤓ PNG';
      btn.onclick = () => this.download(); h.appendChild(btn); this.wrap.appendChild(h);
    }
    this.canvas = document.createElement('canvas');
    this.wrap.appendChild(this.canvas);
    el.appendChild(this.wrap);
    this.last = null;
    this.onclick = null;
    this.canvas.addEventListener('click', (e) => {
      if (!this.onclick || !this.map) return;
      const r = this.canvas.getBoundingClientRect();
      const px = e.clientX - r.left, py = e.clientY - r.top;
      this.onclick(this.map.ix(px), this.map.iy(py));
    });
    if (typeof ResizeObserver !== 'undefined') {
      let w0 = 0;
      new ResizeObserver(() => { const w = this.wrap.clientWidth; if (Math.abs(w - w0) > 2 && this.last) { w0 = w; this.draw(this.last); } }).observe(this.wrap);
    }
  }

  Plot.prototype.download = function () {
    const a = document.createElement('a');
    a.download = (this.opts.title || 'plot').replace(/[^a-z0-9]+/gi, '_') + '.png';
    a.href = this.canvas.toDataURL('image/png'); a.click();
  };

  Plot.prototype.draw = function (spec) {
    this.last = spec;
    const o = Object.assign({}, this.opts, spec.opts || {});
    if (this.titleEl && this.titleEl.textContent !== o.title) this.titleEl.textContent = o.title;
    const cv = this.canvas, dpr = window.devicePixelRatio || 1;
    const W = Math.max(260, this.wrap.clientWidth || 400), H = Math.round(W * (o.aspect));
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.font = FONT;
    const series = spec.series || [];
    const hasCbar = series.some((s) => s.type === 'heatmap' && !s.rgb && s.colorbar !== false);
    const m = { l: 58, r: hasCbar ? 70 : 14, t: 12, b: 42 };
    const pw = W - m.l - m.r, ph = H - m.t - m.b;

    // ---- data ranges ----
    const lx = !!o.logx, ly = !!o.logy;
    const tx = (v) => (lx ? Math.log10(v) : v), ty = (v) => (ly ? Math.log10(v) : v);
    let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
    const acc = (x, y) => {
      if (x !== null && isFinite(x) && (!lx || x > 0)) { xmin = Math.min(xmin, tx(x)); xmax = Math.max(xmax, tx(x)); }
      if (y !== null && isFinite(y) && (!ly || y > 0)) { ymin = Math.min(ymin, ty(y)); ymax = Math.max(ymax, ty(y)); }
    };
    let cats = null;
    series.forEach((s) => {
      if (s.type === 'line' || s.type === 'scatter' || s.type === 'stem') for (let i = 0; i < s.x.length; i++) acc(s.x[i], s.y[i]);
      if (s.type === 'stem') acc(null, s.base !== undefined ? s.base : 0);
      if (s.type === 'bar') { if (s.x) s.x.forEach((v) => acc(v, null)); else cats = s.labels; s.y.forEach((v) => acc(null, v)); acc(null, s.base !== undefined ? s.base : 0); if (s.y2) s.y2.forEach((v) => acc(null, v)); }
      if (s.type === 'heatmap') { acc(s.x0, s.y0); acc(s.x1, s.y1); }
    });
    if (cats) { xmin = -0.5; xmax = cats.length - 0.5; }
    if (spec.xlim) { xmin = tx(spec.xlim[0]); xmax = tx(spec.xlim[1]); }
    if (spec.ylim) { ymin = ty(spec.ylim[0]); ymax = ty(spec.ylim[1]); }
    if (!isFinite(xmin)) { xmin = 0; xmax = 1; }
    if (!isFinite(ymin)) { ymin = 0; ymax = 1; }
    if (xmax - xmin < 1e-12) { xmin -= 0.5; xmax += 0.5; }
    if (ymax - ymin < 1e-12) { ymin -= 0.5; ymax += 0.5; }
    if (!spec.ylim && !ly) { const pad = 0.05 * (ymax - ymin); ymin -= pad; ymax += pad; }
    if (o.equal) { // equal aspect: expand the smaller span
      const sx = (xmax - xmin) / pw, sy = (ymax - ymin) / ph;
      if (sx > sy) { const c = (ymax + ymin) / 2, h = sx * ph / 2; ymin = c - h; ymax = c + h; }
      else { const c = (xmax + xmin) / 2, h = sy * pw / 2; xmin = c - h; xmax = c + h; }
    }
    const X = (v) => m.l + (tx(v) - xmin) / (xmax - xmin) * pw;
    const Y = (v) => m.t + ph - (ty(v) - ymin) / (ymax - ymin) * ph;
    this.map = {
      ix: (px) => { const v = xmin + (px - m.l) / pw * (xmax - xmin); return lx ? Math.pow(10, v) : v; },
      iy: (py) => { const v = ymin + (m.t + ph - py) / ph * (ymax - ymin); return ly ? Math.pow(10, v) : v; }
    };

    // ---- heatmaps first ----
    series.filter((s) => s.type === 'heatmap').forEach((s) => {
      if (s.rgb) { s.z = s.z || s.rgb.map((r) => r.map(() => 0)); s.colorbar = false; s.zmin = 0; s.zmax = 1; }
      const ny = s.z.length, nx = s.z[0].length;
      let zmin = s.zmin, zmax = s.zmax;
      if (zmin === undefined || zmax === undefined) {
        let a = Infinity, b = -Infinity; s.z.forEach((r) => r.forEach((v) => { if (isFinite(v)) { a = Math.min(a, v); b = Math.max(b, v); } }));
        if (zmin === undefined) zmin = a; if (zmax === undefined) zmax = b;
      }
      const off = document.createElement('canvas'); off.width = nx; off.height = ny;
      const og = off.getContext('2d'), img = og.createImageData(nx, ny);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const c = s.rgb ? s.rgb[j][i] : cmap((s.z[j][i] - zmin) / (zmax - zmin || 1)), k = ((ny - 1 - j) * nx + i) * 4;
        img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255;
      }
      og.putImageData(img, 0, 0);
      g.imageSmoothingEnabled = s.smooth !== false;
      const x0 = X(s.x0), x1 = X(s.x1), y0 = Y(s.y0), y1 = Y(s.y1);
      g.drawImage(off, x0, y1, x1 - x0, y0 - y1);
      if (s.colorbar !== false) {
        const cx = W - m.r + 14, cw = 12;
        for (let p = 0; p < ph; p++) { const c = cmap(1 - p / ph); g.fillStyle = `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`; g.fillRect(cx, m.t + p, cw, 1.5); }
        g.strokeStyle = '#999'; g.strokeRect(cx, m.t, cw, ph);
        g.fillStyle = '#333'; g.textAlign = 'left'; g.textBaseline = 'middle';
        const st = niceStep(zmax - zmin, 5);
        for (let v = Math.ceil(zmin / st) * st; v <= zmax + 1e-9; v += st) g.fillText(fmtTick(v, st), cx + cw + 3, m.t + ph - (v - zmin) / (zmax - zmin) * ph);
        if (s.zlabel) { g.save(); g.translate(W - 6, m.t + ph / 2); g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.fillText(s.zlabel, 0, 0); g.restore(); }
      }
    });

    // ---- grid & ticks ----
    g.strokeStyle = '#e9ecef'; g.lineWidth = 1; g.fillStyle = '#495057'; g.textAlign = 'center'; g.textBaseline = 'top';
    const xt = [], yt = [];
    if (cats) { cats.forEach((c, i) => xt.push({ p: m.l + (i - xmin) / (xmax - xmin) * pw, s: c })); }
    else if (lx) { for (let e = Math.floor(xmin); e <= Math.ceil(xmax); e++) if (e >= xmin - 1e-9 && e <= xmax + 1e-9) xt.push({ p: m.l + (e - xmin) / (xmax - xmin) * pw, s: '1e' + e, major: true, e: e }); }
    else { const st = niceStep(xmax - xmin, Math.max(3, pw / 80)); for (let v = Math.ceil(xmin / st) * st; v <= xmax + st * 1e-6; v += st) xt.push({ p: m.l + (v - xmin) / (xmax - xmin) * pw, s: fmtTick(v, st) }); }
    if (ly) { for (let e = Math.floor(ymin); e <= Math.ceil(ymax); e++) if (e >= ymin - 1e-9 && e <= ymax + 1e-9) yt.push({ p: m.t + ph - (e - ymin) / (ymax - ymin) * ph, s: '1e' + e }); }
    else { const st = niceStep(ymax - ymin, Math.max(3, ph / 45)); for (let v = Math.ceil(ymin / st) * st; v <= ymax + st * 1e-6; v += st) yt.push({ p: m.t + ph - (v - ymin) / (ymax - ymin) * ph, s: fmtTick(v, st) }); }
    // minor log grid
    if (ly) { g.strokeStyle = '#f3f4f6'; for (let e = Math.floor(ymin); e <= Math.ceil(ymax); e++) for (let k = 2; k < 10; k++) { const v = e + Math.log10(k); if (v > ymin && v < ymax) { const p = m.t + ph - (v - ymin) / (ymax - ymin) * ph; g.beginPath(); g.moveTo(m.l, p); g.lineTo(m.l + pw, p); g.stroke(); } } }
    if (lx) { g.strokeStyle = '#f3f4f6'; for (let e = Math.floor(xmin); e <= Math.ceil(xmax); e++) for (let k = 2; k < 10; k++) { const v = e + Math.log10(k); if (v > xmin && v < xmax) { const p = m.l + (v - xmin) / (xmax - xmin) * pw; g.beginPath(); g.moveTo(p, m.t); g.lineTo(p, m.t + ph); g.stroke(); } } }
    g.strokeStyle = '#e9ecef';
    const noGrid = series.some((s) => s.type === 'heatmap');
    xt.forEach((t) => { if (!noGrid && !cats) { g.beginPath(); g.moveTo(t.p, m.t); g.lineTo(t.p, m.t + ph); g.stroke(); } g.fillText(t.s, t.p, m.t + ph + 5); });
    g.textAlign = 'right'; g.textBaseline = 'middle';
    yt.forEach((t) => { if (!noGrid) { g.beginPath(); g.moveTo(m.l, t.p); g.lineTo(m.l + pw, t.p); g.stroke(); } g.fillText(t.s, m.l - 6, t.p); });
    g.strokeStyle = '#adb5bd'; g.strokeRect(m.l, m.t, pw, ph);
    g.fillStyle = '#212529'; g.textAlign = 'center'; g.textBaseline = 'bottom';
    if (o.xlabel) g.fillText(o.xlabel, m.l + pw / 2, H - 4);
    if (o.ylabel) { g.save(); g.translate(13, m.t + ph / 2); g.rotate(-Math.PI / 2); g.textBaseline = 'middle'; g.fillText(o.ylabel, 0, 0); g.restore(); }

    // ---- series ----
    g.save(); g.beginPath(); g.rect(m.l, m.t, pw, ph); g.clip();
    let ci = 0; const legend = [];
    series.forEach((s) => {
      if (s.type === 'heatmap') return;
      const col = s.color || PALETTE[ci++ % PALETTE.length];
      g.strokeStyle = col; g.fillStyle = col; g.lineWidth = s.width || 1.8; g.setLineDash(s.dash || []);
      g.globalAlpha = s.alpha !== undefined ? s.alpha : 1;
      if (s.type === 'line') {
        g.beginPath(); let pen = false;
        for (let i = 0; i < s.x.length; i++) {
          const ok = isFinite(s.y[i]) && (!ly || s.y[i] > 0) && (!lx || s.x[i] > 0);
          if (!ok) { pen = false; continue; }
          const px = X(s.x[i]), py = Y(s.y[i]);
          if (!pen) { g.moveTo(px, py); pen = true; } else g.lineTo(px, py);
        }
        g.stroke();
        if (s.markers) for (let i = 0; i < s.x.length; i++) if (isFinite(s.y[i]) && (!ly || s.y[i] > 0)) { g.beginPath(); g.arc(X(s.x[i]), Y(s.y[i]), s.markers, 0, 7); g.fill(); }
      } else if (s.type === 'scatter') {
        const r = s.size || 2;
        for (let i = 0; i < s.x.length; i++) {
          if (!isFinite(s.y[i]) || (ly && s.y[i] <= 0)) continue;
          const px = X(s.x[i]), py = Y(s.y[i]);
          if (s.colors) { g.fillStyle = s.colors[i]; g.strokeStyle = s.colors[i]; }
          if (s.marker === 'x') { g.lineWidth = 2; g.beginPath(); g.moveTo(px - r, py - r); g.lineTo(px + r, py + r); g.moveTo(px + r, py - r); g.lineTo(px - r, py + r); g.stroke(); }
          else if (s.marker === 'ring') { g.beginPath(); g.arc(px, py, r, 0, 7); g.stroke(); }
          else if (r <= 1.6) g.fillRect(px - r, py - r, 2 * r, 2 * r);
          else { g.beginPath(); g.arc(px, py, r, 0, 7); g.fill(); }
        }
      } else if (s.type === 'stem') {
        const b = s.base !== undefined ? s.base : (ly ? Math.pow(10, ymin) : 0);
        for (let i = 0; i < s.x.length; i++) {
          const px = X(s.x[i]); g.beginPath(); g.moveTo(px, Y(b)); g.lineTo(px, Y(s.y[i])); g.stroke();
          g.beginPath(); g.arc(px, Y(s.y[i]), 3, 0, 7); g.fill();
          if (s.labels && s.labels[i]) { g.save(); g.globalAlpha = 1; g.fillStyle = '#212529'; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.font = '11px system-ui'; g.fillText(s.labels[i], px, Y(s.y[i]) - 5); g.restore(); }
        }
      } else if (s.type === 'bar') {
        const n = s.y.length, b = s.base !== undefined ? s.base : Math.max(ymin, Math.min(0, ymax));
        const bw = s.x ? Math.abs(X(s.x[0] + (s.w || (n > 1 ? s.x[1] - s.x[0] : 1))) - X(s.x[0])) * (s.barWidth || 0.92) : pw / (xmax - xmin) * (s.barWidth || 0.7);
        for (let i = 0; i < n; i++) {
          const px = s.x ? X(s.x[i]) : m.l + (i - xmin) / (xmax - xmin) * pw;
          const y0v = s.y2 ? s.y2[i] : b;
          g.fillStyle = s.colors ? s.colors[i] : col;
          const ya = Y(y0v), yb = Y(s.y[i]);
          g.fillRect(px - bw / 2, Math.min(ya, yb), bw, Math.abs(ya - yb));
          if (s.valueLabels) { g.save(); g.fillStyle = '#212529'; g.font = '11px system-ui'; g.textAlign = 'center'; g.textBaseline = s.y[i] >= y0v ? 'bottom' : 'top'; g.fillText(s.valueLabels[i], px, s.y[i] >= y0v ? yb - 2 : yb + 2); g.restore(); }
        }
      } else if (s.type === 'hline') {
        g.beginPath(); g.moveTo(m.l, Y(s.y)); g.lineTo(m.l + pw, Y(s.y)); g.stroke();
      } else if (s.type === 'vline') {
        g.beginPath(); g.moveTo(X(s.x), m.t); g.lineTo(X(s.x), m.t + ph); g.stroke();
      } else if (s.type === 'rect') {
        g.globalAlpha = s.alpha !== undefined ? s.alpha : 0.12;
        const x0 = s.x0 === undefined ? m.l : X(s.x0), x1 = s.x1 === undefined ? m.l + pw : X(s.x1);
        const y0 = s.y0 === undefined ? m.t + ph : Y(s.y0), y1 = s.y1 === undefined ? m.t : Y(s.y1);
        g.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
      } else if (s.type === 'text') {
        g.globalAlpha = 1; g.font = s.font || '11px system-ui'; g.textAlign = s.align || 'left'; g.textBaseline = s.baseline || 'bottom';
        g.fillText(s.text, X(s.x) + (s.dx || 0), Y(s.y) + (s.dy || 0));
      } else if (s.type === 'arrows') { // error vectors from (x,y) to (x2,y2)
        g.lineWidth = s.width || 1; g.beginPath();
        for (let i = 0; i < s.x.length; i++) { g.moveTo(X(s.x[i]), Y(s.y[i])); g.lineTo(X(s.x2[i]), Y(s.y2[i])); }
        g.stroke();
      }
      g.globalAlpha = 1; g.setLineDash([]);
      if (s.label) legend.push({ label: s.label, color: col, type: s.type, dash: s.dash });
    });
    g.restore();

    // ---- legend ----
    if (o.legend && legend.length) {
      g.font = '11px system-ui'; const lh = 16;
      const w = Math.max.apply(null, legend.map((l) => g.measureText(l.label).width)) + 34, h = legend.length * lh + 6;
      let lx0 = m.l + pw - w - 6, ly0 = m.t + 6;
      if (o.legend.indexOf('l') === 1) lx0 = m.l + 6;
      if (o.legend[0] === 'b') ly0 = m.t + ph - h - 6;
      g.fillStyle = 'rgba(255,255,255,0.88)'; g.strokeStyle = '#dee2e6'; g.fillRect(lx0, ly0, w, h); g.strokeRect(lx0, ly0, w, h);
      legend.forEach((l, i) => {
        const yy = ly0 + 3 + i * lh + lh / 2;
        g.strokeStyle = l.color; g.fillStyle = l.color; g.lineWidth = 2; g.setLineDash(l.dash || []);
        if (l.type === 'scatter' || l.type === 'bar') { g.beginPath(); g.arc(lx0 + 14, yy, 4, 0, 7); g.fill(); }
        else { g.beginPath(); g.moveTo(lx0 + 5, yy); g.lineTo(lx0 + 23, yy); g.stroke(); }
        g.setLineDash([]); g.fillStyle = '#212529'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(l.label, lx0 + 28, yy);
      });
    }
  };

  root.Plot = Plot; root.PALETTE = PALETTE; root.cmap = cmap;
})(window);
