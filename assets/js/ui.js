/* Machine Learning Virtual Lab — page scaffold & controls */
(function (root) {
  'use strict';
  const COURSE = 'Machine Learning (SETE10) · VI Sem ETE · SIT Tumakuru';

  function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }

  function init(meta) {
    // ---- header ----
    const hdr = el('header', 'top');
    hdr.innerHTML =
      `<div class="top-in"><a class="crumb" href="../index.html">← All experiments</a><span class="course">${COURSE}</span></div>` +
      `<div class="title-row"><span class="exp-code">${meta.code}</span><h1>${meta.title}</h1></div>` +
      `<div class="tags">${meta.unit ? `<span class="tag unit">${meta.unit}</span>` : ''}` +
      `${meta.lectures ? `<span class="tag">Lectures: ${meta.lectures}</span>` : ''}` +
      `${meta.co ? `<span class="tag co">${meta.co}</span>` : ''}` +
      `${meta.abl ? `<span class="tag abl">${meta.abl}</span>` : ''}</div>` +
      (meta.intro ? `<p class="intro">${meta.intro}</p>` : '');
    document.body.insertBefore(hdr, document.body.firstChild);

    const main = document.getElementById('lab');
    const aside = el('aside', 'controls'); const res = el('section', 'results');
    const status = el('div', 'status', ''); const metrics = el('div', 'metrics'); const plots = el('div', 'plots');
    res.appendChild(status); res.appendChild(metrics); res.appendChild(plots);
    main.appendChild(aside); main.appendChild(res);

    const L = { aside, metricsEl: metrics, plotsEl: plots, status, seed: 12345, fns: [], heavyFns: [], ctl: {} };
    let parent = aside;
    let timer = null, htimer = null, hgen = 0;

    L.groups = {};
    L.group = function (title, key) { const g = el('div', 'cgroup'); if (key) L.groups[key] = g; if (title) g.appendChild(el('div', 'cgroup-t', title)); aside.appendChild(g); parent = g; return g; };
    L.note = function (html) { parent.appendChild(el('div', 'cnote', html)); };

    function row(label, input, out) {
      const r = el('label', 'crow'); const top = el('div', 'crow-top');
      top.appendChild(el('span', 'clabel', label)); if (out) top.appendChild(out);
      r.appendChild(top); r.appendChild(input); parent.appendChild(r); return r;
    }

    L.slider = function (key, label, o) {
      const inp = el('input'); inp.type = 'range';
      const lg = !!o.log;
      const toPos = (v) => (lg ? Math.log10(v) : v), fromPos = (p) => (lg ? Math.pow(10, p) : p);
      inp.min = toPos(o.min); inp.max = toPos(o.max); inp.step = lg ? (toPos(o.max) - toPos(o.min)) / 200 : o.step; inp.value = toPos(o.value);
      const out = el('output', 'cval');
      const fmt = o.fmt || ((v) => (+v).toString());
      const c = {
        get v() { let v = fromPos(+inp.value); if (lg && o.round) v = +v.toPrecision(o.round); return v; },
        set v(x) { inp.value = toPos(x); out.textContent = fmt(this.v) + (o.unit ? ' ' + o.unit : ''); },
        input: inp
      };
      const show = () => { out.textContent = fmt(c.v) + (o.unit ? ' ' + o.unit : ''); };
      show();
      inp.addEventListener('input', () => { show(); L.update(o.heavyOnly); });
      c.row = row(label, inp, out); L.ctl[key] = c; return c;
    };
    L.select = function (key, label, options, value) {
      const s = el('select');
      options.forEach((op) => { const e = el('option'); const v = Array.isArray(op) ? op[0] : op; e.value = v; e.textContent = Array.isArray(op) ? op[1] : op; s.appendChild(e); });
      s.value = value;
      const c = { get v() { const n = Number(s.value); return isNaN(n) ? s.value : n; }, set v(x) { s.value = x; }, input: s };
      s.addEventListener('change', () => L.update());
      c.row = row(label, s); L.ctl[key] = c; return c;
    };
    L.check = function (key, label, value) {
      const r = el('label', 'ccheck'); const i = el('input'); i.type = 'checkbox'; i.checked = !!value;
      r.appendChild(i); r.appendChild(el('span', '', label)); parent.appendChild(r);
      i.addEventListener('change', () => L.update());
      const c = { get v() { return i.checked; }, set v(x) { i.checked = x; }, input: i, row: r }; L.ctl[key] = c; return c;
    };
    L.radio = function (key, label, options, value) {
      const wrap = el('div', 'cradio'); const name = 'r_' + key;
      options.forEach((op) => {
        const lab = el('label'); const i = el('input'); i.type = 'radio'; i.name = name; i.value = op[0]; i.checked = op[0] === value;
        i.addEventListener('change', () => L.update()); lab.appendChild(i); lab.appendChild(el('span', '', op[1])); wrap.appendChild(lab);
      });
      const c = { get v() { const s = wrap.querySelector('input:checked'); return s ? s.value : value; }, set v(x) { const s = wrap.querySelector(`input[value="${x}"]`); if (s) s.checked = true; } };
      c.row = row(label, wrap); L.ctl[key] = c; return c;
    };
    L.text = function (key, label, value, rows) {
      const t = el('textarea', 'ctext'); t.rows = rows || 4; t.value = value || ''; t.spellcheck = false;
      t.addEventListener('input', () => L.update());
      const c = { get v() { return t.value; }, set v(x) { t.value = x; }, input: t };
      c.row = row(label, t); L.ctl[key] = c; return c;
    };
    L.button = function (label, fn, cls) { const b = el('button', 'cbtn ' + (cls || ''), label); b.type = 'button'; b.onclick = fn; parent.appendChild(b); return b; };
    L.showGroup = function (key, on) { const g = L.groups[key]; if (g) g.style.display = on ? '' : 'none'; };
    L.show = function (key, on) { const c = L.ctl[key]; if (c && c.row) c.row.style.display = on ? '' : 'none'; };

    L.plot = function (title, opts, wide) {
      const cell = el('div', 'pcell' + (wide ? ' wide' : '')); plots.appendChild(cell);
      return new Plot(cell, Object.assign({ title: title }, wide ? { aspect: 0.36 } : {}, opts || {}));
    };
    L.panel = function (title, wide) {
      const cell = el('div', 'pcell panel' + (wide ? ' wide' : '')); plots.appendChild(cell);
      if (title) cell.appendChild(el('div', 'plot-title', title));
      const body = el('div', 'panel-body'); cell.appendChild(body); return body;
    };
    L.metrics = function (items) {
      metrics.innerHTML = '';
      items.forEach((m) => {
        const c = el('div', 'metric' + (m.ok === true ? ' ok' : m.ok === false ? ' bad' : ''));
        c.innerHTML = `<div class="m-l">${m.label}</div><div class="m-v">${m.value}${m.unit ? `<span class="m-u">${m.unit}</span>` : ''}</div>` + (m.sub ? `<div class="m-s">${m.sub}</div>` : '');
        metrics.appendChild(c);
      });
    };
    L.table = function (target, head, rows) {
      let h = '<table class="dtab"><thead><tr>' + head.map((x) => `<th>${x}</th>`).join('') + '</tr></thead><tbody>';
      rows.forEach((r) => { h += '<tr' + (r.cls ? ` class="${r.cls}"` : '') + '>' + (r.cells || r).map((x) => `<td>${x}</td>`).join('') + '</tr>'; });
      target.innerHTML = h + '</tbody></table>';
    };

    L.onUpdate = function (fn) { L.fns.push(fn); };
    L.onHeavy = function (fn) { L.heavyFns.push(fn); };
    L.rng = function (k) { return DSP.RNG(L.seed + (k || 0) * 7919); };
    L.newData = function () { L.seed = (Math.random() * 1e9) | 0; L.update(); };

    L.update = function (heavyOnly) {
      if (!heavyOnly) {
        clearTimeout(timer);
        timer = setTimeout(() => { try { L.fns.forEach((f) => f()); } catch (e) { console.error(e); status.textContent = 'Error: ' + e.message; } }, 30);
      }
      if (L.heavyFns.length) {
        clearTimeout(htimer); const my = ++hgen;
        status.textContent = '⏳ updating sweep…'; status.classList.add('busy');
        htimer = setTimeout(() => {
          if (my !== hgen) return;
          try { L.heavyFns.forEach((f) => f()); status.textContent = ''; } catch (e) { console.error(e); status.textContent = 'Error: ' + e.message; }
          status.classList.remove('busy');
        }, 350);
      }
    };
    window.addEventListener('load', () => L.update());
    return L;
  }

  const fmt = {
    f: (d) => (v) => (+v).toFixed(d),
    pct: (v) => (v * 100).toFixed(2),
    db: (v) => (v > 0 ? (20 * Math.log10(v)).toFixed(1) : '-∞'),
    sci: (v) => (v === 0 ? '0' : v < 1e-2 ? v.toExponential(1) : v.toFixed(4))
  };
  root.Lab = { init: init, fmt: fmt };
})(window);
