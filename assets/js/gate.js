/* Machine Learning Virtual Lab — sequential access, grading and grade sync ("gate")
 *
 * • Students sign in with name + USN (kept in their browser).
 * • Experiments unlock one after the other: E(n+1) opens when the checkpoint of E(n) is passed.
 * • Grading: the FIRST complete submission of a checkpoint is graded and locked in:
 *       marks = MARKS.base + MARKS.perItem × (items correct at first submission)   → max 10
 *   The student then keeps correcting until everything is right, which unlocks the next experiment.
 * • Values in the checkpoint are personalised from the USN.
 * • The completion code depends on USN, experiment and marks, so marks in a report can't be edited.
 * • If ENDPOINT (a Google Apps Script web-app URL, see backend/Code.gs) is set, every graded
 *   first attempt and every completion is sent to the instructor's Google Sheet.
 */
(function (root) {
  'use strict';
  // ================= settings for the course instructor =================
  const SALT = 'SIT-ETE-SETE10-EVEN-2025-26';          // must equal SALT in backend/Code.gs; change every semester
  const FACULTY_HASH = '48b9254a';                      // hash of faculty passcode (default "photonics@sit" → change on faculty.html)
  const ENDPOINT = '';                                   // paste the Apps Script web-app URL here (…/exec). Empty = offline mode
  const MARKS = { base: 5, perItem: 1 };                 // 5 for completing + 1 per item right at first submission
  const COURSE = { code: 'SETE10', name: 'Machine Learning', term: 'VI Sem ETE · Even 2025-26' };
  // ======================================================================
  const KEY = 'sit-ml-lab-v1';

  const UNITS = {
    1: 'Introduction: supervised learning and Bayesian decision theory',
    2: 'Parametric methods and multivariate methods',
    3: 'Dimensionality reduction and clustering',
    4: 'Nonparametric methods and decision trees',
    5: 'Linear discrimination, SVM and multilayer perceptrons'
  };
  const EXPS = [
    { id: 'e01', code: 'E1', unit: 1, file: 'e01-learning-a-class.html', title: 'Learning a Class from Examples', blurb: 'Rectangle hypotheses S and G, version space, noise, VC dimension and the PAC sample bound.', tags: 'Lectures 2–4 · CO1' },
    { id: 'e02', code: 'E2', unit: 1, file: 'e02-regression-model-selection.html', title: 'Regression, Model Selection & Generalisation', blurb: 'Polynomial least squares, training vs validation error, under/over-fitting, ridge regularisation.', tags: 'Lectures 5–7, 14 · CO2' },
    { id: 'e03', code: 'E3', unit: 1, file: 'e03-bayes-decision.html', title: 'Bayesian Decision Theory', blurb: 'Posteriors, discriminants, losses and risk, the reject option and Bayes error.', tags: 'Lectures 8–10 · CO1' },
    { id: 'e04', code: 'E4', unit: 2, file: 'e04-mle-estimators.html', title: 'Maximum Likelihood & Evaluating an Estimator', blurb: 'MLE for Bernoulli and Gaussian, bias, variance and MSE of estimators, Bayes\' (MAP) estimator.', tags: 'Lectures 11–13 · CO2' },
    { id: 'e05', code: 'E5', unit: 2, file: 'e05-multivariate-classification.html', title: 'Multivariate Normal & Parametric Classification', blurb: 'Mahalanobis distance, quadratic vs linear vs nearest-mean discriminants, parameter counts.', tags: 'Lectures 15–18 · CO2' },
    { id: 'e06', code: 'E6', unit: 3, file: 'e06-pca.html', title: 'Principal Components Analysis', blurb: 'Covariance eigenvectors, proportion of variance, scree plot, projection and reconstruction.', tags: 'Lectures 19–20 · CO3' },
    { id: 'e07', code: 'E7', unit: 3, file: 'e07-lda.html', title: 'Linear Discriminant Analysis (Fisher)', blurb: 'Within/between scatter, Fisher direction, class separation vs PCA projection.', tags: 'Lecture 21 · CO3' },
    { id: 'e08', code: 'E8', unit: 3, file: 'e08-kmeans.html', title: 'k-Means Clustering', blurb: 'Step-by-step Lloyd iterations, initialisation, reconstruction error and the elbow method.', tags: 'Lectures 22–23 · CO4' },
    { id: 'e09', code: 'E9', unit: 3, file: 'e09-em-gmm.html', title: 'Expectation–Maximisation for Gaussian Mixtures', blurb: 'Soft responsibilities, M-step updates, log-likelihood ascent, comparison with k-means.', tags: 'Lectures 24–25 · CO4' },
    { id: 'e10', code: 'E10', unit: 3, file: 'e10-hierarchical.html', title: 'Hierarchical Clustering', blurb: 'Single, complete, average and Ward linkage, dendrograms, choosing the number of clusters.', tags: 'Lecture 26 · CO4' },
    { id: 'e11', code: 'E11', unit: 4, file: 'e11-nonparametric.html', title: 'Nonparametric Density Estimation & k-NN', blurb: 'Histogram, Parzen (kernel) and k-NN density estimates; k-NN classification regions.', tags: 'Lectures 27–30 · CO4' },
    { id: 'e12', code: 'E12', unit: 4, file: 'e12-decision-tree.html', title: 'Decision Trees, Pruning & Rule Extraction', blurb: 'Entropy and Gini impurity, univariate splits, depth and pre-pruning, IF-THEN rules.', tags: 'Lectures 31–34 · CO2, CO3' },
    { id: 'e13', code: 'E13', unit: 5, file: 'e13-perceptron-svm.html', title: 'Perceptron & Support Vector Machine', blurb: 'Geometry of g(x)=wᵀx+w₀, perceptron learning, Boolean functions, optimal separating hyperplane.', tags: 'Lectures 35–40 · CO5' },
    { id: 'e14', code: 'E14', unit: 5, file: 'e14-mlp-backprop.html', title: 'Multilayer Perceptron & Backpropagation', blurb: 'Train a one-hidden-layer network: XOR, circles, spirals and nonlinear regression.', tags: 'Lectures 39–42 · CO5' }
  ];
  const MAXM = 10;

  // ---------- hashing ----------
  function h32(str, seed) {
    let h = (0x811c9dc5 ^ (seed || 0)) >>> 0;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995) >>> 0; h ^= h >>> 15; return h >>> 0;
  }
  const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function codeFor(usn, id, marks) {
    const a = h32(SALT + '|' + usn + '|' + id + '|' + marks, 1), b = h32(SALT + '|' + id + '|' + marks + '|' + usn, 7);
    let s = '', x = a; for (let i = 0; i < 4; i++) { s += ALPH[x % 32]; x = Math.floor(x / 32); }
    s += '-'; x = b; for (let i = 0; i < 4; i++) { s += ALPH[x % 32]; x = Math.floor(x / 32); }
    return s;
  }
  const normUSN = (u) => (u || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
  const facHash = (p) => h32('fac|' + p).toString(16).padStart(8, '0');

  // ---------- storage ----------
  let mem = null;
  function load() {
    if (mem) return mem;
    try { mem = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { mem = mem || {}; }
    mem.done = mem.done || {}; mem.tries = mem.tries || {}; mem.first = mem.first || {}; mem.outbox = mem.outbox || [];
    return mem;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* storage unavailable */ } }
  function student() { return load().student || null; }
  function signIn(name, usn) {
    const s = load(); usn = normUSN(usn); name = (name || '').trim();
    if (!name || usn.length < 6) return 'Enter your full name and USN (e.g. 1SI23ET001).';
    if (s.student && s.student.usn !== usn) { s.done = {}; s.tries = {}; s.first = {}; s.outbox = []; }
    s.student = { name, usn }; save(); return null;
  }
  function isDone(id) { const s = load(), st = s.student, d = s.done[id]; return !!(st && d && d.code === codeFor(st.usn, id, d.marks)); }
  function marksOf(id) { return isDone(id) ? load().done[id].marks : null; }
  function total() { return EXPS.reduce((a, e) => a + (marksOf(e.id) || 0), 0); }
  function faculty() { return !!load().faculty; }
  function index(id) { return EXPS.findIndex((e) => e.id === id); }
  function unlocked(id) { if (faculty()) return true; if (!student()) return false; const i = index(id); return i <= 0 || isDone(EXPS[i - 1].id); }
  function nextOpen() { for (const e of EXPS) if (!isDone(e.id)) return e; return null; }
  function bump(id) { const s = load(); s.tries[id] = (s.tries[id] || 0) + 1; save(); }

  // ---------- grade sync (Google Apps Script) ----------
  let flushing = false;
  function queue(ev) { const s = load(); s.outbox.push(ev); save(); flush(); }
  function flush() {
    const s = load(); if (!ENDPOINT || flushing || !s.outbox.length || typeof fetch === 'undefined') return;
    flushing = true; const ev = s.outbox[0];
    fetch(ENDPOINT, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(ev) })
      .then(() => { const t = load(); t.outbox.shift(); save(); flushing = false; setSyncState('saved'); if (t.outbox.length) flush(); })
      .catch(() => { flushing = false; setSyncState('offline'); });
  }
  let syncEl = null;
  function setSyncState(st) {
    if (!syncEl) return;
    const n = load().outbox.length;
    syncEl.textContent = !ENDPOINT ? '' : n ? `⏳ ${n} result(s) waiting to be sent (will retry)` : st === 'saved' ? '☁ marks recorded with your faculty' : '';
  }
  function event(type, id, extra) {
    const st = student(); if (!st) return;
    queue(Object.assign({ type, course: COURSE.code, usn: st.usn, name: st.name, exp: id, t: new Date().toISOString() }, extra));
  }
  function fetchJSON(params) {
    const q = Object.keys(params).map((k) => k + '=' + encodeURIComponent(params[k])).join('&');
    return fetch(ENDPOINT + (ENDPOINT.indexOf('?') >= 0 ? '&' : '?') + q).then((r) => r.json());
  }
  function restoreFromServer() {
    const st = student(); if (!ENDPOINT) return Promise.resolve('Online restore is not set up for this lab; use Import report.');
    if (!st) return Promise.resolve('Sign in first.');
    return fetchJSON({ action: 'progress', usn: st.usn }).then((d) => {
      const s = load(); let k = 0;
      (d.items || []).forEach((it) => { if (it.code === codeFor(st.usn, it.exp, +it.marks)) { s.done[it.exp] = { code: it.code, marks: +it.marks, t: it.t, tries: +it.tries || 0 }; s.first[it.exp] = s.first[it.exp] || { score: +it.marks - MARKS.base, t: it.t }; k++; } });
      save(); return k ? null : 'No completed experiments found on the server for ' + st.usn + '.';
    }).catch(() => 'Could not reach the grade server. Try again later or use Import report.');
  }
  function fetchGrades(key) { return fetchJSON({ action: 'grades', key }); }

  // ---------- report ----------
  function localStamp(t) { const d = new Date(t); if (isNaN(d)) return String(t).slice(0, 16).replace('T', ' '); const p = (x) => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; }
  function report() {
    const s = load(), st = s.student; if (!st) return '';
    let r = `${COURSE.name} (${COURSE.code}) — Virtual Lab progress report\nSIT Tumakuru · Dept. of ETE · ${COURSE.term}\n`;
    r += `Name: ${st.name}\nUSN: ${st.usn}\nGenerated: ${new Date().toLocaleString()}\n\n`;
    EXPS.forEach((e) => {
      const d = s.done[e.id];
      r += isDone(e.id) ? `${e.code.padEnd(4)} DONE  ${localStamp(d.t)}  marks=${d.marks}/${MAXM}  checks=${d.tries}  code ${d.code}  ${e.title}\n` : `${e.code.padEnd(4)} ----  ${e.title}\n`;
    });
    r += `\nTotal: ${total()} / ${EXPS.length * MAXM}\n`;
    return r;
  }
  function parseReport(txt) {
    const m = /USN:\s*([0-9A-Za-z]+)/.exec(txt || ''), n = /Name:\s*(.+)/.exec(txt || ''), usn = m ? normUSN(m[1]) : '', items = [];
    (txt || '').split(/\r?\n/).forEach((line) => {
      const x = /^(E\d+)\s+DONE\s+(\S+\s+\S+)\s+marks=(\d+)\/\d+\s+checks=(\d+)\s+code\s+([A-Z0-9]{4}-[A-Z0-9]{4})/.exec(line.trim());
      if (x) { const e = EXPS.find((q) => q.code === x[1]); if (e) items.push({ e, t: x[2], marks: +x[3], tries: +x[4], code: x[5], ok: x[5] === codeFor(usn, e.id, +x[3]) }); }
    });
    return { usn, name: n ? n[1].trim() : '', items };
  }
  function importReport(txt) {
    const p = parseReport(txt); if (!p.usn) return 'No USN found in the pasted text.';
    const st = student();
    if (!st) { const err = signIn(p.name || 'Student', p.usn); if (err) return err; }
    else if (st.usn !== p.usn) return `This report belongs to ${p.usn}, but you are signed in as ${st.usn}.`;
    const s = load(); let k = 0;
    p.items.forEach((it) => { if (it.ok) { s.done[it.e.id] = { code: it.code, marks: it.marks, t: it.t.replace(' ', 'T'), tries: it.tries }; s.first[it.e.id] = { score: it.marks - MARKS.base, t: it.t }; k++; } });
    save(); return k ? null : 'No valid completion codes found.';
  }
  function resetAll() { const s = load(); s.done = {}; s.tries = {}; s.first = {}; s.outbox = []; delete s.student; save(); }
  function checkPass(p) { return facHash(p) === FACULTY_HASH; }
  function setFaculty(pass) { if (!checkPass(pass)) return false; load().faculty = true; save(); return true; }
  function clearFaculty() { delete load().faculty; save(); }

  function pick(id, key, arr) { const st = student(), usn = st ? st.usn : 'GUEST'; return arr[h32(SALT + '#' + usn + '#' + id + '#' + key, 3) % arr.length]; }
  function seed(id, key) { const st = student(), usn = st ? st.usn : 'GUEST'; return h32(SALT + '$' + usn + '$' + id + '$' + (key || ''), 11); }

  // ---------- DOM ----------
  function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function signInForm(onDone) {
    const f = el('form', 'signin');
    f.innerHTML = '<input name="nm" placeholder="Full name" autocomplete="name" required><input name="usn" placeholder="USN, e.g. 1SI23ET001" required><button class="cbtn" type="submit">Start the lab</button><div class="err"></div>';
    f.onsubmit = (ev) => { ev.preventDefault(); const err = signIn(f.nm.value, f.usn.value); if (err) f.querySelector('.err').textContent = err; else onDone(); };
    return f;
  }
  function guard(id) {
    const i = index(id), e = EXPS[i];
    document.title = `${e.code} · ${e.title} — ML Virtual Lab`;
    flush();
    if (unlocked(id)) return true;
    const ov = el('div', 'lock-ov'), box = el('div', 'lock-box');
    if (!student()) {
      box.innerHTML = '<div class="lock-ic">🔐</div><h2>Sign in to start the Machine Learning Virtual Lab</h2><p>Experiments open one after the other — E1 first. Your marks are recorded from your first checkpoint submission.</p>';
      box.appendChild(signInForm(() => location.reload()));
    } else {
      const prev = EXPS[i - 1], nx = nextOpen();
      box.innerHTML = `<div class="lock-ic">🔒</div><h2>${e.code} is locked</h2><p>Complete the checkpoint of <b>${prev.code} · ${prev.title}</b> to unlock this experiment.</p>` +
        `<a class="cbtn" href="${nx ? nx.file : prev.file}">Go to ${nx ? nx.code : prev.code} →</a><p class="small"><a href="../index.html">← All experiments</a></p>`;
    }
    ov.appendChild(box); document.body.appendChild(ov); document.body.classList.add('locked');
    return false;
  }

  // spec = { id, tasks:[{html, answer, tol, abs, unit}], mcq:[{q, opts, a}] }
  function checkpoint(spec) {
    const id = spec.id, i = index(id), e = EXPS[i], nx = EXPS[i + 1], st = student();
    const nItems = spec.tasks.length + (spec.mcq || []).length;
    const sec = el('section', 'checkpoint');
    sec.innerHTML = `<div class="cp-head"><h2>Lab checkpoint — ${e.code}</h2><span class="cp-who">${st ? esc(st.name) + ' · ' + esc(st.usn) : 'not signed in (guest values)'}</span></div>` +
      `<p class="cp-intro">Use the simulation above. The values are <b>personalised for your USN</b>. <b>Grading:</b> your <u>first complete submission</u> is graded — ${MARKS.base} marks for completing the experiment plus ${MARKS.perItem} for every item right at that first submission (max ${MAXM}). Fill in every item before you press <i>Submit</i>. After that you may correct and re-check freely; ${nx ? `getting all ${nItems} right unlocks <b>${nx.code} · ${nx.title}</b>` : 'getting all right completes the lab'}.</p>`;
    const list = el('ol', 'cp-list'); sec.appendChild(list);
    const state = [];
    spec.tasks.forEach((t) => {
      const li = el('li', 'cp-item');
      const tolTxt = t.abs !== undefined && !t.tol ? `± ${t.abs}` : `± ${+((t.tol || 0.02) * 100).toFixed(1)} %`;
      li.innerHTML = `<div class="cp-q">${t.html}</div><div class="cp-a"><input inputmode="decimal" placeholder="your answer"><span class="cp-u">${t.unit || ''}</span><span class="cp-tol">tolerance ${tolTxt}</span><span class="cp-fb"></span></div>`;
      list.appendChild(li); state.push({ kind: 'num', t, li, ok: false });
    });
    (spec.mcq || []).forEach((q, k) => {
      const li = el('li', 'cp-item'), name = 'mcq_' + id + '_' + k;
      li.innerHTML = `<div class="cp-q">${q.q}</div><div class="cp-opts">` + q.opts.map((o, j) => `<label><input type="radio" name="${name}" value="${j}"> <span>${o}</span></label>`).join('') + '</div><span class="cp-fb"></span>';
      list.appendChild(li); state.push({ kind: 'mcq', q, li, name, ok: false });
    });
    const bar = el('div', 'cp-bar'), btn = el('button', 'cbtn cp-check', ''), res = el('div', 'cp-res');
    btn.type = 'button'; bar.appendChild(btn); bar.appendChild(res); sec.appendChild(bar);
    syncEl = el('span', 'sync'); bar.appendChild(syncEl);
    const scoreBox = el('div', 'cp-score'), doneBox = el('div', 'cp-done'); sec.appendChild(scoreBox); sec.appendChild(doneBox);

    const parse = (v) => { v = (v || '').trim().replace(/,/g, '').replace(/×\s*10\^?/i, 'e').replace(/x10\^?/i, 'e'); return v === '' ? NaN : Number(v); };
    const first = () => load().first[id];
    function paint() {
      btn.textContent = first() ? 'Re-check answers' : 'Submit for grading';
      const f = first();
      scoreBox.style.display = f ? '' : 'none';
      if (f) scoreBox.innerHTML = `📝 Graded first submission: <b>${f.score} / ${nItems}</b> correct → <b>${MARKS.base + MARKS.perItem * f.score} / ${MAXM} marks</b> (recorded ${localStamp(f.t)}).`;
      setSyncState('');
    }
    function showDone() {
      const d = load().done[id];
      doneBox.innerHTML = `<div class="cp-ok">✅ <b>${e.code} completed</b> — ${localStamp(d.t)} · marks <b>${d.marks}/${MAXM}</b><br>Completion code: <code class="code">${d.code}</code>` +
        (nx ? ` &nbsp; <a class="cbtn inline" href="${nx.file}">Next: ${nx.code} · ${nx.title} →</a>` : ' &nbsp; 🎉 All experiments done — see your total on the <a href="../index.html">home page</a>.') + '</div>';
    }
    btn.onclick = () => {
      if (!student()) { res.textContent = 'Sign in on the home page first.'; return; }
      let nOk = 0, blank = 0;
      state.forEach((s) => {
        const fb = s.li.querySelector('.cp-fb');
        if (s.kind === 'num') {
          const x = parse(s.li.querySelector('input').value), a = s.t.answer;
          const tol = Math.max((s.t.tol === undefined ? (s.t.abs !== undefined ? 0 : 0.02) : s.t.tol) * Math.abs(a), s.t.abs || 0);
          if (!isFinite(x)) blank++;
          s.ok = isFinite(x) && Math.abs(x - a) <= tol + 1e-12; fb.textContent = !isFinite(x) ? 'enter a number' : s.ok ? '✓' : '✗ not within tolerance';
        } else {
          const c = s.li.querySelector(`input[name="${s.name}"]:checked`); if (!c) blank++;
          s.ok = !!c && +c.value === s.q.a; fb.textContent = !c ? 'choose an option' : s.ok ? '✓' : '✗';
        }
        fb.className = 'cp-fb ' + (s.ok ? 'ok' : 'bad'); if (s.ok) nOk++;
      });
      if (!first() && blank) { state.forEach((s) => { s.li.querySelector('.cp-fb').textContent = ''; }); res.textContent = `Answer all ${nItems} items before submitting — ${blank} still empty. (Nothing was graded.)`; return; }
      bump(id);
      const s0 = load();
      if (!first()) { s0.first[id] = { score: nOk, t: new Date().toISOString() }; save(); event('first', id, { score: nOk, items: nItems, marks: MARKS.base + MARKS.perItem * nOk, tries: s0.tries[id] }); }
      res.textContent = `${nOk} / ${nItems} correct`;
      if (nOk === nItems && !isDone(id)) {
        const marks = MARKS.base + MARKS.perItem * first().score, code = codeFor(student().usn, id, marks);
        s0.done[id] = { code, marks, t: new Date().toISOString(), tries: s0.tries[id] || 0 }; save();
        event('complete', id, { marks, code, tries: s0.tries[id], score: first().score, items: nItems });
      }
      paint(); if (isDone(id)) { showDone(); refreshNav(); }
    };
    paint(); if (isDone(id)) showDone();
    const foot = document.querySelector('footer.foot');
    document.body.insertBefore(sec, foot);
    const nav = el('nav', 'expnav'); document.body.insertBefore(nav, foot);
    function refreshNav() {
      const pv = EXPS[i - 1];
      nav.innerHTML = (pv ? `<a href="${pv.file}">← ${pv.code} · ${pv.title}</a>` : '<span></span>') + '<a href="../index.html">All experiments</a>' +
        (nx ? (unlocked(nx.id) ? `<a href="${nx.file}">${nx.code} · ${nx.title} →</a>` : `<span class="dim">🔒 ${nx.code} · ${nx.title}</span>`) : '<span></span>');
    }
    refreshNav();
    if (faculty()) document.body.insertBefore(el('div', 'fac-banner', 'Faculty mode — all experiments unlocked on this browser. <a href="../faculty.html">Faculty page</a>'), document.body.firstChild);
  }

  root.Gate = { EXPS, UNITS, COURSE, MARKS, MAXM, ENDPOINT, codeFor, normUSN, facHash, checkPass, student, signIn, isDone, marksOf, total, unlocked, nextOpen, faculty, setFaculty, clearFaculty,
    report, parseReport, importReport, resetAll, pick, seed, guard, checkpoint, signInForm, esc, flush, restoreFromServer, fetchGrades, pending: () => load().outbox.length };
})(window);
