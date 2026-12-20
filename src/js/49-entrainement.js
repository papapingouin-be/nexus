/* =====================================================================
   6.3 — ENTRAÎNEMENT
   Petit perceptron multicouche (une couche cachée, tanh) entraîné dans la page, en JavaScript pur (CPU).
   Les poids apprennent sur les lignes d'un CSV : descente de gradient Adam, mini-lots, découpage
   entraînement / validation reproductible (graine). Pas de GPU, pas de bibliothèque : limité aux petits modèles
   et à quelques dizaines de milliers de lignes. Le modèle entraîné n'est pas branché au chat (SmolLM2 reste inchangé).
   Jeu de données synthétique « ESP8266 vibrations moteur » : fictif, pour éprouver la chaîne ; ce n'est pas une mesure.
   ===================================================================== */
const TR_MAX_ROWS = 60000, TR_MAX_H = 64, TR_MAX_EPOCHS = 2000;
const TR_DEF = {H: 16, epochs: 60, lr: 0.01, bs: 32, seed: 42, split: 0.2};
let TR = {raw: null, name: '', ds: null, model: null, hist: [], run: false, stop: false, err: null, note: '', target: null};

/* Générateur reproductible (mulberry32) */
function trRng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/* Nombre au format français ou anglais ; NaN si vide ou non numérique */
function trNum(v) {
  const s = String(v ?? '').trim().replace(/^([-+]?\d+),(\d+)$/, '$1.$2');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return NaN;
  return Number(s);
}

/* Lit un CSV : colonne cible (par défaut la dernière), entrées numériques, lignes incomplètes écartées. */
function trParseDataset(text, target) {
  const raw = String(text).replace(/^\uFEFF/, ''), rows = csvParse(raw, csvDelim(raw));
  if (rows.length < 21) return {err: 'moins de 20 lignes de données (en-tête compris : ' + rows.length + ' ligne(s))'};
  const head = rows[0].map(h => h.trim()), body = rows.slice(1);
  const ti = target && head.includes(target) ? head.indexOf(target) : head.length - 1;
  const cell = (r, i) => (r[i] ?? '').trim();
  const isNum = i => body.every(r => cell(r, i) === '' || !Number.isNaN(trNum(cell(r, i))));
  const feats = head.map((_, i) => i).filter(i => i !== ti && isNum(i) && body.some(r => cell(r, i) !== ''));
  if (!feats.length) return {err: 'aucune colonne numérique à utiliser comme entrée'};
  const tv = body.map(r => cell(r, ti));
  const numT = tv.every(v => v !== '' && !Number.isNaN(trNum(v)));
  const kind = numT && new Set(tv).size > 10 ? 'reg' : 'class';
  const X = [], Y = [], keep = [];
  let dropped = 0;
  body.forEach((r, k) => {
    if (tv[k] === '') { dropped++; return; }
    const x = feats.map(i => trNum(cell(r, i)));
    if (x.some(Number.isNaN)) { dropped++; return; }
    X.push(x); keep.push(k);
    Y.push(kind === 'reg' ? trNum(tv[k]) : tv[k]);
  });
  if (X.length > TR_MAX_ROWS) return {err: X.length + ' lignes : au-delà de ' + TR_MAX_ROWS + ' la page se bloque. Réduire le fichier (échantillon).'};
  if (X.length < 20) return {err: 'après écart des lignes incomplètes, il reste ' + X.length + ' ligne(s) utilisable(s)'};
  const classes = kind === 'class' ? [...new Set(Y)].sort((a, b) => (trNum(a) - trNum(b)) || (a < b ? -1 : a > b ? 1 : 0)) : null;
  const Yi = kind === 'class' ? Y.map(v => classes.indexOf(v)) : Y;
  return {ok: true, ds: {head, target: head[ti], feats: feats.map(i => head[i]), excluded: head.filter((h, i) => i !== ti && !feats.includes(i)), kind, X, Y: Yi, classes, n: X.length, dropped}};
}

/* Jeu synthétique : vibrations d'un moteur mesurées par un ESP8266 (accéléromètre, 1 kHz, fenêtres de 256 points).
   Le fichier ne contient que les caractéristiques calculées sur chaque fenêtre. Données fictives. */
function trSynth(n, seed) {
  const rng = trRng(seed), g = () => { let u = 0, v = 0; while (!u) u = rng(); while (!v) v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const FS = 1000, N = 256, cls = ['sain', 'desequilibre', 'roulement'], out = ['rms_g,pic_g,crete,kurtosis,amp_1x,amp_2x,temp_c,etat'];
  for (let r = 0; r < n; r++) {
    const etat = cls[r % 3], fr = 23 + 4 * rng(), ph = 2 * Math.PI * rng();
    const a1 = etat === 'desequilibre' ? 1.0 + 0.5 * rng() : 0.4 + 0.3 * rng(), a2 = 0.1 + 0.1 * rng();
    const sd = 0.08 + 0.04 * rng(), x = new Float64Array(N);
    for (let t = 0; t < N; t++) x[t] = a1 * Math.sin(2 * Math.PI * fr * t / FS + ph) + a2 * Math.sin(4 * Math.PI * fr * t / FS + ph) + sd * g();
    if (etat === 'roulement') {   // chocs périodiques d'un défaut de bague, amortis à 300 Hz
      const per = Math.round(FS / (90 + 40 * rng())), amp = 0.6 + 0.6 * rng(); let s0 = Math.floor(rng() * per);
      for (let k = s0; k < N; k += per) for (let d = 0; d < 30 && k + d < N; d++) x[k + d] += amp * Math.exp(-d / 6) * Math.sin(2 * Math.PI * 300 * d / FS);
    }
    let mu = 0; for (const v of x) mu += v / N;
    let m2 = 0, m4 = 0, pk = 0; for (const v of x) { const e = v - mu; m2 += e * e / N; m4 += e ** 4 / N; pk = Math.max(pk, Math.abs(v)); }
    const rms = Math.sqrt(m2), amp = f => { let c = 0, s = 0; for (let t = 0; t < N; t++) { c += x[t] * Math.cos(2 * Math.PI * f * t / FS); s += x[t] * Math.sin(2 * Math.PI * f * t / FS); } return 2 / N * Math.hypot(c, s); };
    const temp = etat === 'sain' ? 40 + 4 * g() : etat === 'desequilibre' ? 44 + 4 * g() : 46 + 5 * g();
    out.push([rms, pk, pk / rms, m4 / (m2 * m2), amp(fr), amp(2 * fr), temp, etat].map((v, i) => i === 7 ? v : v.toFixed(3)).join(','));
  }
  return out.join('\n') + '\n';
}

/* Entraînement. hooks.onEpoch(rec) après chaque époque ; hooks.stop() → true pour arrêter proprement. */
async function trTrain(ds, cfg, hooks = {}) {
  const rng = trRng(cfg.seed), n = ds.X.length;
  const idx = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  const nVal = Math.max(1, Math.round(n * cfg.split)), va = idx.slice(0, nVal), tr = idx.slice(nVal);
  const nIn = ds.feats.length, nO = ds.kind === 'class' ? ds.classes.length : 1, nH = cfg.H;
  const mean = new Float64Array(nIn), std = new Float64Array(nIn);
  for (const i of tr) for (let j = 0; j < nIn; j++) mean[j] += ds.X[i][j] / tr.length;
  for (const i of tr) for (let j = 0; j < nIn; j++) std[j] += (ds.X[i][j] - mean[j]) ** 2 / tr.length;
  for (let j = 0; j < nIn; j++) std[j] = Math.sqrt(std[j]) || 1;
  const Xn = ds.X.map(r => Float64Array.from(r, (v, j) => (v - mean[j]) / std[j]));
  let ym = 0, ys = 1;
  if (ds.kind === 'reg') { for (const i of tr) ym += ds.Y[i] / tr.length; let s = 0; for (const i of tr) s += (ds.Y[i] - ym) ** 2 / tr.length; ys = Math.sqrt(s) || 1; }
  const T = i => ds.kind === 'class' ? ds.Y[i] : (ds.Y[i] - ym) / ys;

  const oB1 = nH * nIn, oW2 = oB1 + nH, oB2 = oW2 + nO * nH, P = oB2 + nO;
  const p = new Float64Array(P), m = new Float64Array(P), v = new Float64Array(P), g = new Float64Array(P);
  const a1 = Math.sqrt(6 / (nIn + nH)), a2 = Math.sqrt(6 / (nH + nO));
  for (let i = 0; i < oB1; i++) p[i] = (2 * rng() - 1) * a1;
  for (let i = oW2; i < oB2; i++) p[i] = (2 * rng() - 1) * a2;
  const h = new Float64Array(nH), o = new Float64Array(nO), dO = new Float64Array(nO), dH = new Float64Array(nH);
  const fwd = x => {
    for (let j = 0; j < nH; j++) { let s = p[oB1 + j]; const b = j * nIn; for (let i = 0; i < nIn; i++) s += p[b + i] * x[i]; h[j] = Math.tanh(s); }
    for (let k = 0; k < nO; k++) { let s = p[oB2 + k]; const b = oW2 + k * nH; for (let j = 0; j < nH; j++) s += p[b + j] * h[j]; o[k] = s; }
  };
  const lossGrad = y => {   // remplit dO (gradient de la perte par rapport aux sorties), retourne la perte
    if (ds.kind === 'class') {
      let mx = -Infinity; for (let k = 0; k < nO; k++) mx = Math.max(mx, o[k]);
      let z = 0; for (let k = 0; k < nO; k++) { dO[k] = Math.exp(o[k] - mx); z += dO[k]; }
      for (let k = 0; k < nO; k++) dO[k] /= z;
      const L = -Math.log(Math.max(dO[y], 1e-12)); dO[y] -= 1; return L;
    }
    const e = o[0] - y; dO[0] = e; return 0.5 * e * e;
  };
  const backward = x => {
    for (let k = 0; k < nO; k++) { g[oB2 + k] += dO[k]; const b = oW2 + k * nH; for (let j = 0; j < nH; j++) g[b + j] += dO[k] * h[j]; }
    for (let j = 0; j < nH; j++) { let s = 0; for (let k = 0; k < nO; k++) s += dO[k] * p[oW2 + k * nH + j]; dH[j] = s * (1 - h[j] * h[j]); }
    for (let j = 0; j < nH; j++) { g[oB1 + j] += dH[j]; const b = j * nIn; for (let i = 0; i < nIn; i++) g[b + i] += dH[j] * x[i]; }
  };
  let t = 0; const B1 = 0.9, B2 = 0.999, EPS = 1e-8;
  const adam = scale => {
    t++; const c1 = 1 - B1 ** t, c2 = 1 - B2 ** t;
    for (let i = 0; i < P; i++) { const gi = g[i] * scale; m[i] = B1 * m[i] + (1 - B1) * gi; v[i] = B2 * v[i] + (1 - B2) * gi * gi; p[i] -= cfg.lr * (m[i] / c1) / (Math.sqrt(v[i] / c2) + EPS); g[i] = 0; }
  };
  const evalSet = list => {   // métriques sur un ensemble, sans mise à jour
    let L = 0, ok = 0, mae = 0, sse = 0, sst = 0, ybar = 0; const cm = nO > 1 ? Array.from({length: nO}, () => new Array(nO).fill(0)) : null;
    for (const i of list) { fwd(Xn[i]); if (ds.kind === 'class') { L += lossGrad(T(i)); let best = 0; for (let k = 1; k < nO; k++) if (o[k] > o[best]) best = k; if (best === ds.Y[i]) ok++; cm[ds.Y[i]][best]++; } else { const e = o[0] - T(i); L += 0.5 * e * e; mae += Math.abs(e * ys); sse += (e * ys) ** 2; ybar += ds.Y[i] / list.length; } }
    if (ds.kind === 'reg') for (const i of list) sst += (ds.Y[i] - ybar) ** 2;
    return ds.kind === 'class' ? {loss: L / list.length, acc: ok / list.length, cm} : {loss: L / list.length, mae: mae / list.length, r2: sst ? 1 - sse / sst : NaN};
  };

  const hist = []; let stopped = false;
  for (let ep = 1; ep <= cfg.epochs; ep++) {
    if (hooks.stop && hooks.stop()) { stopped = true; break; }
    for (let i = tr.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [tr[i], tr[j]] = [tr[j], tr[i]]; }
    let sum = 0;
    for (let b = 0; b < tr.length; b += cfg.bs) {
      const end = Math.min(tr.length, b + cfg.bs);
      for (let q = b; q < end; q++) { const i = tr[q]; fwd(Xn[i]); sum += lossGrad(T(i)); backward(Xn[i]); }
      adam(1 / (end - b));
    }
    const ttr = evalSet(tr), tva = evalSet(va);
    const rec = {ep, trainLoss: sum / tr.length, valLoss: tva.loss, trainMetric: ttr.acc ?? ttr.r2, valMetric: tva.acc ?? tva.r2};
    hist.push(rec); if (hooks.onEpoch) hooks.onEpoch(rec, hist);
    await new Promise(r => setTimeout(r, 0));
  }
  const fin = evalSet(va);
  const model = {format: 'nexus-mlp', version: 1, nexus: '6.3', kind: ds.kind, target: ds.target, features: ds.feats,
    classes: ds.classes, norm: {mean: Array.from(mean), std: Array.from(std), ym, ys}, arch: {nIn, nH, nO, act: 'tanh'},
    params: Array.from(p, x => +x.toFixed(6)), cfg: {...cfg}, split: {train: tr.length, val: va.length, seed: cfg.seed},
    final: ds.kind === 'class' ? {valAcc: fin.acc, valLoss: fin.loss, confusion: fin.cm} : {valMAE: fin.mae, valR2: fin.r2, valLoss: fin.loss},
    epochs: hist.length, stopped};
  return {model, hist, valIdx: va, stopped};
}

/* Prédiction avec un modèle exporté (même calcul que l'entraînement). x : valeurs brutes des entrées, dans l'ordre des features. */
function trForward(m, x) {
  const {nIn, nH, nO} = m.arch, pr = m.params, xn = x.map((v, j) => (v - m.norm.mean[j]) / m.norm.std[j]);
  const oB1 = nH * nIn, oW2 = oB1 + nH, oB2 = oW2 + nO * nH, hv = new Array(nH), ov = new Array(nO);
  for (let j = 0; j < nH; j++) { let s = pr[oB1 + j]; for (let i = 0; i < nIn; i++) s += pr[j * nIn + i] * xn[i]; hv[j] = Math.tanh(s); }
  for (let k = 0; k < nO; k++) { let s = pr[oB2 + k]; for (let j = 0; j < nH; j++) s += pr[oW2 + k * nH + j] * hv[j]; ov[k] = s; }
  if (m.kind === 'reg') return {value: ov[0] * m.norm.ys + m.norm.ym};
  const mx = Math.max(...ov), e = ov.map(v => Math.exp(v - mx)), z = e.reduce((a, b) => a + b, 0), probs = e.map(v => v / z);
  const best = probs.indexOf(Math.max(...probs));
  return {label: m.classes[best], probs};
}

/* ----- Réception d'un CSV collé ou choisi (prototype ESP8266) : validation des colonnes et aperçu, sans entraînement ----- */
const RX_PREVIEW_ROWS = 5, RX_MIN_ROWS = 20;
const RX_LABEL_NAMES = /^(étiquette|etiquette|label|etat|état|classe|cible|target)$/i;
function rxReceive(text) {
  const raw = String(text ?? '').replace(/^\uFEFF/, '');
  const out = {ok: false, raw, errors: [], warnings: [], delim: ',', head: [], cols: [], rows: [], n: 0, label: -1};
  if (!raw.trim()) { out.errors.push('aucun texte : coller un CSV ou choisir un fichier'); return out; }
  out.delim = csvDelim(raw);
  const all = csvParse(raw, out.delim);
  if (all.length < 2) { out.errors.push('il faut une ligne d\'en-tête et au moins une ligne de données'); return out; }
  const head = all[0].map((h, i) => h.trim() || 'colonne ' + (i + 1));
  const dup = [...new Set(head.filter((h, i) => head.indexOf(h) !== i))];
  if (dup.length) out.errors.push('noms de colonnes en double : ' + dup.join(', '));
  if (head.length < 2) out.errors.push('au moins deux colonnes sont nécessaires (entrées et étiquette)');
  const body = all.slice(1);
  if (body.length < RX_MIN_ROWS) out.errors.push('moins de ' + RX_MIN_ROWS + ' lignes de données (' + body.length + ')');
  if (body.length > TR_MAX_ROWS) out.errors.push(body.length + ' lignes : au-delà de ' + TR_MAX_ROWS + ', réduire le fichier');
  const ragged = body.filter(r => r.length !== head.length).length;
  if (ragged) out.warnings.push(ragged + ' ligne(s) n\'ont pas ' + head.length + ' valeurs (complétées par des vides, ou tronquées)');
  out.rows = body.map(r => head.map((_, j) => (r[j] ?? '').trim()));
  out.cols = head.map((name, j) => {
    const vals = out.rows.map(r => r[j]), missing = vals.filter(v => v === '').length;
    const kind = missing < vals.length && vals.every(v => v === '' || !Number.isNaN(trNum(v))) ? 'nombre' : 'texte';
    return {name, kind, missing};
  });
  const hint = head.findIndex(h => RX_LABEL_NAMES.test(h));
  out.label = hint >= 0 ? hint : head.length - 1;
  out.cols.forEach((c, j) => { if (c.missing) out.warnings.push('« ' + c.name + ' » : ' + c.missing + ' valeur(s) vide(s)'); });
  const texts = out.cols.filter((c, j) => c.kind === 'texte' && j !== out.label).map(c => c.name);
  if (texts.length) out.warnings.push('colonnes non numériques, exclues des entrées : ' + texts.join(', '));
  out.head = head; out.n = out.rows.length;
  out.ok = out.errors.length === 0;
  return out;
}
let RX = null;
function rxPreviewHtml(r) {
  const meta = r.n + ' ligne(s) · ' + r.head.length + ' colonne(s) · délimiteur « ' + (r.delim === '\t' ? 'tabulation' : r.delim) + ' » · étiquette : ' + (r.label >= 0 ? '<b>' + esc(r.head[r.label]) + '</b>' : '—');
  const table = r.head.length ? '<div style="overflow:auto;max-width:100%"><table class="simt"><tr>' + r.head.map((h, j) => '<th' + (j === r.label ? ' class="on"' : '') + '>' + esc(h) + ' <small>' + r.cols[j].kind + '</small></th>').join('') + '</tr>' +
    r.rows.slice(0, RX_PREVIEW_ROWS).map(row => '<tr>' + row.map(v => '<td>' + esc(v) + '</td>').join('') + '</tr>').join('') + '</table></div>' : '';
  const list = (items, cls) => items.map(s => '<p class="mini ' + cls + '">' + esc(s) + '</p>').join('');
  return '<p class="mini">' + meta + '</p>' + table + list(r.errors, 'err') + list(r.warnings, '') + (r.ok ? '<p class="mini">Colonnes valides : prêt pour l\'entraînement.</p>' : '');
}
function rxPreview(text) {
  RX = rxReceive(text);
  $('rxBox').innerHTML = rxPreviewHtml(RX);
  $('rxLoad').disabled = !RX.ok || TR.run;
}

/* ----- Interface : vue Entraînement ----- */
function trReadCfg() {
  const num = (id, d, lo, hi) => Math.max(lo, Math.min(hi, Number($(id).value) || d));
  return {H: num('trH', TR_DEF.H, 1, TR_MAX_H), epochs: num('trEp', TR_DEF.epochs, 1, TR_MAX_EPOCHS), lr: num('trLr', TR_DEF.lr, 0.00001, 1),
    bs: num('trBs', TR_DEF.bs, 1, 4096), seed: Math.round(num('trSeed', TR_DEF.seed, 0, 2147483647)), split: TR_DEF.split};
}
function trLoad(text, name, target) {
  const r = trParseDataset(text, target);
  TR.raw = text; TR.name = name; TR.model = null; TR.hist = []; TR.err = null;
  if (!r.ok) { TR.ds = null; TR.err = r.err; TR.note = ''; }
  else { TR.ds = r.ds; TR.target = r.ds.target; TR.note = r.ds.n + ' lignes utilisables' + (r.ds.dropped ? ' · ' + r.ds.dropped + ' écartée(s), incomplètes' : '') + (r.ds.excluded.length ? ' · colonnes non numériques ignorées : ' + r.ds.excluded.join(', ') : ''); }
  renderTrain();
}
function trEstimate(cfg, rows) {
  const ops = rows * cfg.epochs * cfg.H * 6 * (TR.ds ? TR.ds.feats.length + (TR.ds.classes ? TR.ds.classes.length : 1) : 1);
  return ops < 3e8 ? 'quelques secondes' : ops < 3e9 ? 'de l\'ordre de la minute' : 'plusieurs minutes : réduire les époques ou H';
}
async function trStart() {
  if (TR.run || !TR.ds) return;
  const cfg = trReadCfg(); TR.run = true; TR.stop = false; TR.hist = []; TR.model = null; TR.err = null;
  const t0 = performance.now(); renderTrain();
  try {
    const res = await trTrain(TR.ds, cfg, {stop: () => TR.stop, onEpoch: (rec) => { TR.hist.push(rec); if (rec.ep % 3 === 0 || rec.ep === cfg.epochs) renderTrainCurve(); renderTrainLive(); }});
    res.model.ms = performance.now() - t0; TR.model = res.model; TR.hist = res.hist;
    log('Entraînement · ' + TR.name + ' · ' + res.hist.length + ' époque(s) · ' + (res.model.ms / 1000).toFixed(1) + ' s' + (res.stopped ? ' · arrêté' : ''));
  } catch (e) { TR.err = String(e.message || e); }
  finally { TR.run = false; renderTrain(); }
}
function trExport() {
  if (!TR.model) return;
  const blob = new Blob([JSON.stringify(TR.model, null, 1)], {type: 'application/json'}), a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'nexus-modele-' + (TR.name || 'donnees').replace(/\.[^.]+$/, '').replace(/[^\w-]+/g, '-') + '.json';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function trCurveSvg() {
  const H = TR.hist; if (!H.length) return '<p class="mini">La courbe de perte apparaît pendant l\'entraînement.</p>';
  const W = 640, Hh = 190, pad = 34, maxE = Math.max(...H.map(r => r.ep), 2), vals = H.flatMap(r => [r.trainLoss, r.valLoss]).filter(Number.isFinite);
  const top = Math.max(...vals, 1e-9), bot = Math.min(...vals, 0);
  const X = ep => pad + (W - pad - 8) * (ep - 1) / Math.max(1, maxE - 1), Y = v => Hh - pad + 8 - (Hh - pad - 8) * (v - bot) / Math.max(top - bot, 1e-9);
  const line = (k, cls) => '<polyline class="' + cls + '" fill="none" stroke="' + (cls === 'trl' ? '#5ec8e8' : '#f0a040') + '" stroke-width="2" points="' + H.map(r => X(r.ep).toFixed(1) + ',' + Y(r[k]).toFixed(1)).join(' ') + '"/>';
  return '<svg viewBox="0 0 ' + W + ' ' + Hh + '" role="img" aria-label="Perte par époque" style="max-width:' + W + 'px;width:100%;height:auto;font-size:11px">' +
    '<line x1="' + pad + '" y1="' + (Hh - pad + 8) + '" x2="' + W + '" y2="' + (Hh - pad + 8) + '" stroke="#28617a"/><line x1="' + pad + '" y1="8" x2="' + pad + '" y2="' + (Hh - pad + 8) + '" stroke="#28617a"/>' +
    '<text x="' + pad + '" y="' + (Hh - 4) + '" font-size="10" fill="#9fd7e8">époque 1 → ' + maxE + '</text><text x="2" y="14" font-size="10" fill="#9fd7e8">' + fmt(top, 3) + '</text><text x="2" y="' + (Hh - pad + 8) + '" font-size="10" fill="#9fd7e8">' + fmt(bot, 3) + '</text>' +
    line('trainLoss', 'trl') + line('valLoss', 'val') + '</svg><p class="mini"><span style="color:#f0a040">━ validation</span> · <span style="color:#5ec8e8">━ entraînement</span> · perte moyenne par époque (OBS)</p>';
}
function renderTrainCurve() { const c = $('trCurve'); if (c) c.innerHTML = trCurveSvg(); }
function renderTrainLive() {
  const r = TR.hist[TR.hist.length - 1]; if (!r) return;
  $('trMetrics').innerHTML = '<span>époque <b>' + r.ep + '</b> / ' + TR.hist.length + '</span><span>perte entraînement <b>' + fmt(r.trainLoss, 4) + '</b></span><span>perte validation <b>' + fmt(r.valLoss, 4) + '</b></span>';
}
function renderTrain() {
  if (S.view !== 'train' || !$('viewTrain')) return;
  const ds = TR.ds, cfg = trReadCfg();
  $('trSrcMeta').textContent = TR.name ? TR.name + (ds ? ' · ' + ds.n + ' lignes' : '') : 'aucune donnée';
  $('trDataNote').textContent = TR.err ? 'Données refusées : ' + TR.err : TR.note || 'Choisir un CSV : la dernière colonne est la cible par défaut (étiquette ou valeur à prédire).';
  $('trDataNote').className = 'mini' + (TR.err ? ' err' : '');
  const docs = DOCS.filter(d => d.file && /\.(csv|tsv)$/i.test(d.name));
  $('trDocs').innerHTML = docs.length ? '<small class="mini">Depuis Mes documents :</small> ' + docs.map(d => '<button data-trdoc="' + d.id + '">' + esc(d.name) + '</button>').join(' ') : '';
  $('trDocs').querySelectorAll('[data-trdoc]').forEach(b => b.onclick = async () => { const d = dDocOf(b.dataset.trdoc); if (d?.file) trLoad(await d.file.text(), d.name, null); });
  const sel = $('trTarget'); sel.innerHTML = ds ? ds.head.map(h => '<option' + (h === ds.target ? ' selected' : '') + '>' + esc(h) + '</option>').join('') : '<option>—</option>';
  sel.disabled = !ds || TR.run;
  if (ds) $('trTask').textContent = ds.kind === 'class' ? 'classification · ' + ds.classes.length + ' classe(s) : ' + ds.classes.join(', ') : 'régression · valeur numérique à prédire';
  else $('trTask').textContent = '—';
  $('trEntrees').textContent = ds ? ds.feats.join(', ') : '—';
  const est = ds ? (trEstimate(cfg, Math.round(ds.n * 0.8)) ) : '—';
  $('trEst').textContent = ds ? 'Durée estimée : ' + est + ' · CPU de la page, aucun GPU' : '';
  ['trH', 'trEp', 'trLr', 'trBs', 'trSeed'].forEach(id => { $(id).disabled = TR.run; });
  $('trGo').disabled = TR.run || !ds; $('trStop').disabled = !TR.run; $('trExp').disabled = !TR.model || TR.run;
  $('trPredict').hidden = !TR.model;
  if (TR.model) {
    const m = TR.model, f = m.final;
    $('trResMeta').textContent = (m.kind === 'class' ? 'classification' : 'régression') + ' · ' + m.arch.nIn + ' → ' + m.arch.nH + ' tanh → ' + m.arch.nO + ' · ' + m.params.length + ' paramètres' + (m.stopped ? ' · arrêté' : '');
    $('trFinal').innerHTML = m.kind === 'class'
      ? '<p>Précision sur validation <b>' + fmt(100 * f.valAcc, 1) + ' %</b> (' + m.split.val + ' lignes non vues) · hasard : ' + fmt(100 / m.classes.length, 1) + ' %</p>' + trConfusion(m)
      : '<p>Erreur moyenne sur validation <b>' + fmt(f.valMAE, 3) + '</b> · R² <b>' + fmt(f.valR2, 3) + '</b> (' + m.split.val + ' lignes)</p>';
    $('trPredForm').innerHTML = m.features.map((f, i) => '<label>' + esc(f) + ' <input type="number" step="any" data-tri="' + i + '" value="' + (m.norm.mean[i]).toFixed(3) + '"></label>').join('');
    $('trPredRes').textContent = '';
  } else { $('trResMeta').textContent = '—'; $('trFinal').innerHTML = TR.err && !TR.run ? '<p class="err">' + esc(TR.err) + '</p>' : '<p class="mini">Aucun modèle entraîné.</p>'; $('trPredForm').innerHTML = ''; }
  renderTrainCurve();
  renderTrainLive();
  $('trMetrics').hidden = !TR.hist.length;
}
function trConfusion(m) {
  const cm = m.final.confusion; if (!cm) return '';
  return '<table class="simt"><tr><th>réel \\ prédit</th>' + m.classes.map(c => '<th>' + esc(c) + '</th>').join('') + '</tr>' +
    cm.map((row, i) => '<tr><th>' + esc(m.classes[i]) + '</th>' + row.map((v, j) => '<td' + (i === j ? ' class="on"' : '') + '>' + v + '</td>').join('') + '</tr>').join('') + '</table>';
}
function trPredict() {
  if (!TR.model) return;
  const x = [...document.querySelectorAll('[data-tri]')].map(i => Number(i.value));
  if (x.some(Number.isNaN)) { $('trPredRes').textContent = 'valeurs non numériques'; return; }
  const r = trForward(TR.model, x);
  $('trPredRes').innerHTML = r.label !== undefined
    ? '<b>' + esc(r.label) + '</b> · ' + r.probs.map((p, i) => esc(TR.model.classes[i]) + ' ' + fmt(100 * p, 1) + ' %').join(' · ')
    : '<b>' + fmt(r.value, 3) + '</b> (valeur prédite de « ' + esc(TR.model.target) + ' »)';
}
function trBindView() {
  if (!$('viewTrain') || $('viewTrain').dataset.bound) return;
  $('viewTrain').dataset.bound = '1';
  $('trSynth').onclick = () => trLoad(trSynth(600, 7), 'vibrations-esp8266-synthetique.csv', null);
  $('trPickFile').onclick = () => $('trFile').click();
  $('trFile').onchange = async e => { const f = e.target.files[0]; if (f) { const t = await f.text(); trLoad(t, f.name, null); rxPreview(t); } e.target.value = ''; };
  $('rxPreview').onclick = () => rxPreview($('rxPaste').value);
  $('rxLoad').onclick = () => { if (RX?.ok) trLoad(RX.raw, 'collage-csv.csv', null); };
  $('trTarget').onchange = e => { if (TR.raw) trLoad(TR.raw, TR.name, e.target.value); };
  $('trGo').onclick = trStart;
  $('trStop').onclick = () => { TR.stop = true; };
  $('trExp').onclick = trExport;
  $('trPredBtn').onclick = trPredict;
}
