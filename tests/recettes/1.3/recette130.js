// Recette NEXUS 1.3 — affichage sur écran de téléphone. Chrome (Playwright) en ÉMULATION de téléphone (isMobile, écran tactile,
// densité 2), file://, vrais workers, hors ligne. Ce n'est pas un vrai téléphone : ni Safari iOS, ni Chrome Android, ni leurs barres d'adresse réelles.
// LLM : PACK DE TEST à poids aléatoires (fenêtre 4096). Encodeur : all-MiniLM-L6-v2 réel. Corpus : corpus-rag.
// Les attentes portent sur la géométrie mesurée (getBoundingClientRect, styles calculés) et sur l'état de l'application, pas sur l'apparence.
// Usage : node recette130.js nexus-v1.3.html nexus-v1.2.html LANGDIR_1.3 LANGDIR_1.2
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const DIR = __dirname, HTML = process.argv[2], HTML12 = process.argv[3], LANG13 = process.argv[4], LANG12 = process.argv[5];
const SHOTS = path.join(DIR, 'shots130'); fs.mkdirSync(SHOTS, { recursive: true });
const M = p => path.join(DIR, 'modelsdir', p);
const LLM = ['transformers.min.js', 'ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm'].map(M).concat(['config.json', 'tokenizer.json', 'tokenizer_config.json', 'generation_config.json', 'onnx/model_q4.onnx'].map(f => path.join(DIR, 'testpack_long', f)));
const MINI = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'model.onnx'].map(f => path.join(DIR, 'minilm_real', f));
const CORPUS = ['atelier-nord-relais-R17.txt', 'serre-lumen-arrosage.txt', 'station-borealis-guide.txt'].map(f => path.join(DIR, '..', 'corpus', f));
const results = [];
const rec = (id, status, proof) => { results.push({ id, status, proof }); console.log(`${status.padEnd(12)} ${id} — ${proof}`); };
const ORT_WARN = /VerifyEachNodeIsAssignedToAnEp|onnxruntime.*\[W:|powerPreference option is currently ignored/;
const VIEWS = ['infer', 'embed', 'index', 'tools', 'circuits', 'exercises', 'acquire'];
const PHONES = [{ name: '360', width: 360, height: 740 }, { name: '390', width: 390, height: 844 }, { name: '430', width: 430, height: 932 }];

// Géométrie de l'écran courant : débordement horizontal, cibles tactiles, taille du texte, chevauchements de cadres.
const GEO = `(() => {
  const W = innerWidth, H = innerHeight, out = { sw: document.documentElement.scrollWidth, W, over: [], small: [], tiny: [], overlap: [], minFont: 99, nText: 0, nTargets: 0 };
  const vis = el => { for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return false; if (e.tagName === 'DIALOG' && !e.open) return false; } return el.getClientRects().length > 0; };
  const clipX = el => { for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) { const o = getComputedStyle(e).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') return e; } return null; };
  const name = e => (e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\\s+/).join('.') : '')) + (e.textContent ? ' «' + e.textContent.trim().slice(0, 24) + '»' : '');
  const scope = document.querySelector('dialog[open]') || document.body;
  for (const e of scope.querySelectorAll('*')) {
    if (e.closest('#anim') || e.closest('svg') && e.tagName !== 'svg') continue;
    if (!vis(e)) continue;
    const r = e.getBoundingClientRect(); if (r.width === 0 && r.height === 0) continue;
    const c = clipX(e);
    if (!c && (r.right > W + 1 || r.left < -1)) out.over.push(name(e) + ' [' + Math.round(r.left) + '→' + Math.round(r.right) + ']');
    if (e.matches('button,select,input:not([type=checkbox]):not([type=radio]):not([type=file]),textarea,[role=button],.exItem')) {
      out.nTargets++;
      if (r.height < 43.5 || r.width < 43.5) out.small.push(name(e) + ' ' + Math.round(r.width) + '×' + Math.round(r.height));
    }
  }
  const tw = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  for (let n; (n = tw.nextNode());) {
    if (!n.data.trim()) continue; const p = n.parentElement; if (!p || p.closest('svg') || p.closest('#anim') || p.closest('script,style,option') || !vis(p)) continue;
    const fs = parseFloat(getComputedStyle(p).fontSize); out.nText++;
    const tag = p.closest('.t,.wb,.exk');   // étiquettes de nature (OBS, EST, W…) : 10 px au moins
    if (fs < out.minFont) out.minFont = fs;
    if (fs < (tag ? 9.9 : 11.5)) out.tiny.push(Math.round(fs * 10) / 10 + 'px ' + name(p));
  }
  const main = [...document.querySelectorAll('main')].find(m => !m.hidden);
  if (main && !document.querySelector('dialog[open]')) {
    const boxes = [...main.querySelectorAll('section.box')].filter(vis).map(b => [b.id || b.className, b.getBoundingClientRect()]);
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const [a, A] = boxes[i], [b, B] = boxes[j]; if (A.left < B.right - 1 && B.left < A.right - 1 && A.top < B.bottom - 1 && B.top < A.bottom - 1) out.overlap.push(a + '/' + b); }
  }
  const uniq = a => [...new Set(a)];
  out.over = uniq(out.over); out.small = uniq(out.small); out.tiny = uniq(out.tiny);
  return out;
})()`;
const geoIssues = g => [g.sw > g.W ? 'défilement horizontal ' + g.sw + ' > ' + g.W : null, g.over.length ? g.over.length + ' élément(s) hors écran : ' + g.over.slice(0, 4).join(', ') : null,
  g.small.length ? g.small.length + ' cible(s) < 44 px : ' + g.small.slice(0, 5).join(', ') : null, g.tiny.length ? g.tiny.length + ' texte(s) trop petits : ' + g.tiny.slice(0, 4).join(', ') : null,
  g.overlap.length ? 'cadres superposés : ' + g.overlap.join(', ') : null].filter(Boolean);

async function open(label, { url = HTML, vp = PHONES[1], args = [], mobile = true } = {}) {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args });
  const ctx = await browser.newContext(mobile ? { viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, acceptDownloads: true } : { viewport: vp, deviceScaleFactor: 1, acceptDownloads: true });
  const page = await ctx.newPage();
  const P = { browser, ctx, page, errors: [], net: [], label };
  const err = t => { if (!ORT_WARN.test(t)) P.errors.push(t); };
  page.on('pageerror', e => err('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') err('console: ' + m.text()); });
  page.on('worker', w => w.on('console', m => { if (m.type() === 'error') err('worker: ' + m.text()); }));
  ctx.on('request', r => { const u = r.url(); if (!/^(file|blob|data):/.test(u)) P.net.push(u); });
  P.ev = (f, a) => page.evaluate(f, a);
  P.geo = () => page.evaluate(GEO);
  P.view = async v => { await page.tap(`#modes button[data-mode=${v}]`); await page.waitForFunction(v => S.view === v, v); await page.waitForTimeout(150); };
  P.close = () => P.ev(() => { const d = document.getElementById('modal'); if (d.open) d.close(); });
  P.idle = (t = 180000) => page.waitForFunction(() => S.phase !== 'running' && S.phase !== 'stopping' && S.phase !== 'loading', null, { timeout: t });
  P.loadLLM = async () => { await page.setInputFiles('#fileInput', LLM); await page.tap('#btnLoad'); await page.waitForFunction(() => S.phase === 'ready', null, { timeout: 180000 }); };
  P.shot = (n, full = false) => page.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: full });
  await page.goto('file://' + url); await page.waitForFunction(() => typeof X !== 'undefined' && X.persist !== null);
  return P;
}
const reset = async P => { await P.ev(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('nexus.')) localStorage.removeItem(k); }); await P.ev(() => clearIndex()); await P.page.reload(); await P.page.waitForFunction(() => X.persist !== null); };

(async () => {
  // ================= M-01 / M-02 / M-03 : 7 vues × 3 largeurs de téléphone, au repos =================
  {
    const per = [], all = { over: 0, small: 0, tiny: 0, overlap: 0, sw: 0 }; let minFont = 99, nT = 0, nX = 0; const errs = [];
    for (const vp of PHONES) {
      const P = await open('rest' + vp.name, { vp }); await reset(P);
      for (const v of VIEWS) {
        await P.view(v); await P.page.evaluate(() => window.scrollTo(0, 0));
        const g = await P.geo(); const is = geoIssues(g);
        all.sw += g.sw > g.W; all.over += g.over.length; all.small += g.small.length; all.tiny += g.tiny.length; all.overlap += g.overlap.length; minFont = Math.min(minFont, g.minFont); nT += g.nTargets; nX += g.nText;
        if (is.length) per.push(vp.name + ' ' + v + ' : ' + is.join(' ; '));
        if (vp.name === '390') { await P.shot('130-' + v + '-390'); await P.shot('130-' + v + '-390-page', true); }
        if (vp.name !== '390' && v === 'infer') await P.shot('131-infer-' + vp.name);
      }
      errs.push(...P.errors); await P.browser.close();
    }
    rec('M-01 (aucun défilement horizontal)', all.sw === 0 && all.over === 0 ? 'PASS' : 'FAIL', `7 vues × 360, 390, 430 px (émulation téléphone) : largeur de page > écran ${all.sw} fois ; éléments sortant de l'écran hors cadres à défilement interne : ${all.over}`);
    rec('M-02 (cibles tactiles ≥ 44 px)', all.small === 0 ? 'PASS' : 'FAIL', `${nT} boutons, listes et champs visibles mesurés ; plus petits que 44 × 44 px : ${all.small}`);
    rec('M-03 (texte lisible)', all.tiny === 0 ? 'PASS' : 'FAIL', `${nX} textes visibles mesurés ; plus petit corps : ${minFont} px (étiquettes OBS/EST/ILL/W : 10 px, le reste ≥ 11,5 px) ; textes sous ce seuil : ${all.tiny} ; cadres superposés : ${all.overlap}`);
    if (per.length) console.log('  détail :\n  ' + per.join('\n  '));
    if (errs.length) console.log('  erreurs : ' + errs.slice(0, 3).join(' | '));
  }

  const P = await open('main'); const page = P.page; await reset(P);
  const setGen = o => P.ev(o => { Object.assign(gen, o); renderAll(); }, o);

  // ================= M-04 menu ☰ =================
  {
    const st = () => P.ev(() => { const vis = id => { const e = document.getElementById(id); const r = e.getBoundingClientRect(); return getComputedStyle(e).display !== 'none' && r.height > 0 ? Math.round(r.height) : 0; }; return { open: document.body.classList.contains('menuOpen'), exp: document.getElementById('btnMenu').getAttribute('aria-expanded'), btn: ['btnContract', 'btnLearn', 'btnSettings', 'btnAbout'].map(vis), badge: vis('engineBadge'), hdr: Math.round(document.querySelector('header').getBoundingClientRect().height), set: document.getElementById('btnSettings').getBoundingClientRect().width }; });
    const closed0 = await st();
    await page.tap('#btnMenu'); const opened = await st(); await P.shot('132-menu-ouvert');
    const gm = await P.geo();
    await page.keyboard.press('Escape'); const esc = await st();
    await page.tap('#btnMenu'); await page.tap('#btnSettings'); await page.waitForTimeout(300);
    const dlg = await P.ev(() => { const d = document.getElementById('modal'), r = d.getBoundingClientRect(); return { open: d.open, r: [r.left, r.top, r.width, r.height].map(Math.round), sw: d.scrollWidth, cw: d.clientWidth, menu: document.body.classList.contains('menuOpen') }; });
    const gd = await P.geo(); await P.shot('133-parametres-plein-ecran'); await P.close();
    await page.tap('#btnMenu'); await page.tap('#modes button[data-mode=index]'); const nav = await st(); const v = await P.ev(() => S.view); await P.view('infer');
    const ok = !closed0.open && closed0.btn.every(h => h === 0) && opened.open && opened.exp === 'true' && opened.btn.every(h => h >= 44) && opened.badge > 0 && !esc.open && dlg.open && !dlg.menu && dlg.r[0] === 0 && dlg.r[2] === 390 && dlg.sw <= dlg.cw && geoIssues(gd).length === 0 && geoIssues(gm).length === 0 && !nav.open && v === 'index';
    rec('M-04 (menu ☰ repliable)', ok ? 'PASS' : 'FAIL', `fermé : en-tête ${closed0.hdr} px, 4 boutons masqués ; ouvert (aria-expanded=${opened.exp}) : Contrat, Comprendre, ⚙, ⓘ hauts de ${opened.btn.join('/')} px + badge moteur, en-tête ${opened.hdr} px ; Échap referme : ${!esc.open} ; ⚙ ouvre les paramètres plein écran (${dlg.r.join(', ')}), menu refermé : ${!dlg.menu}, défilement interne horizontal : ${dlg.sw > dlg.cw ? 'OUI' : 'non'}${geoIssues(gd).length ? ' — ' + geoIssues(gd).join(' ; ') : ''} ; choisir une vue referme le menu : ${!nav.open} (vue ${v})`);
  }

  // ================= M-05 cadres repliables =================
  {
    const boxes = await P.ev(() => [...document.querySelectorAll('#viewInfer section.box')].map(b => b.id));
    const r = [];
    for (const id of boxes) {
      const h0 = await P.ev(id => document.getElementById(id).getBoundingClientRect().height, id);
      await page.locator('#' + id + '>.fold').scrollIntoViewIfNeeded(); await page.tap('#' + id + '>.fold');
      const f = await P.ev(id => { const b = document.getElementById(id); return { h: b.getBoundingClientRect().height, folded: b.classList.contains('folded'), shown: [...b.children].filter(c => getComputedStyle(c).display !== 'none').map(c => c.className || c.tagName), modal: document.getElementById('modal').open }; }, id);
      if (id === 'cpuBox') await P.shot('134-cadres-replies');
      r.push({ id, h0, f });
    }
    const gF = await P.geo();
    for (const id of boxes) await page.tap('#' + id + '>.fold');
    const back = await P.ev(ids => ids.map(id => [document.getElementById(id).classList.contains('folded'), Math.round(document.getElementById(id).getBoundingClientRect().height)]), boxes);
    const ok = r.every(x => x.f.folded && x.f.h < x.h0 && x.f.h <= 90 && !x.f.modal && x.f.shown.every(c => /ttl|meta|fold/.test(c))) && back.every(([f], i) => !f && Math.abs(back[i][1] - r[i].h0) <= 2) && geoIssues(gF).length === 0;
    rec('M-05 (cadres repliables)', ok ? 'PASS' : 'FAIL', `vue Inférence, ${boxes.length} cadres : ${r.map(x => x.id + ' ' + Math.round(x.h0) + '→' + Math.round(x.f.h) + ' px').join(', ')} ; seuls titre et résumé restent ; le ▾ de STOCKAGE n'ouvre pas le gestionnaire : ${!r[0].f.modal} ; dépliés : hauteurs retrouvées à 2 px près : ${back.every(([f], i) => !f && Math.abs(back[i][1] - r[i].h0) <= 2)}`);
  }

  // ================= M-06 barre d'actions collée en bas, ⋯ =================
  {
    const bars = [];
    for (const v of VIEWS.filter(v => v !== 'acquire')) {
      await P.view(v); await P.ev(() => window.scrollTo(0, document.documentElement.scrollHeight / 3));
      const b = await P.ev(() => { const m = [...document.querySelectorAll('main')].find(m => !m.hidden), bar = m.querySelector(':scope>.bar'), r = bar.getBoundingClientRect(), more = bar.querySelector('.more'); const vis = e => getComputedStyle(e).display !== 'none';
        return { bottom: Math.round(r.bottom), H: innerHeight, h: Math.round(r.height), prim: [...bar.querySelectorAll(':scope>button:not(.sec):not(.more)')].filter(vis).map(e => e.id), sec: [...bar.querySelectorAll('.sec')].map(e => [e.id, vis(e)]), more: !!more }; });
      let opened = null;
      if (b.more) { await page.tap(`#view${{ infer: 'Infer', embed: 'Emb', index: 'Idx', tools: 'Tools', circuits: 'Cir', exercises: 'Ex' }[v]}>.bar>.more`); opened = await P.ev(() => { const bar = [...document.querySelectorAll('main')].find(m => !m.hidden).querySelector(':scope>.bar'); return { open: bar.classList.contains('open'), sec: [...bar.querySelectorAll('.sec')].map(e => getComputedStyle(e).display !== 'none'), h: Math.round(bar.getBoundingClientRect().height), bottom: Math.round(bar.getBoundingClientRect().bottom) }; }); if (v === 'infer') await P.shot('135-barre-ouverte'); }
      bars.push({ v, ...b, opened });
      if (b.more) { const gO = await P.geo(); if (geoIssues(gO).length) bars.at(-1).geo = geoIssues(gO); await page.tap(`#view${{ infer: 'Infer', embed: 'Emb', index: 'Idx', tools: 'Tools', circuits: 'Cir', exercises: 'Ex' }[v]}>.bar>.more`); }
    }
    await P.ev(() => window.scrollTo(0, 0)); await P.view('infer');
    const ok = bars.every(b => b.bottom === b.H && (!b.more || (b.sec.every(([, s]) => !s) && b.opened.open && b.opened.sec.every(Boolean) && b.opened.bottom === b.H && !b.geo)));
    rec('M-06 (barre d\'actions en bas, ⋯ repliable)', ok ? 'PASS' : 'FAIL', bars.map(b => `${b.v} : collée en bas ${b.bottom === b.H ? 'oui' : 'NON (' + b.bottom + '/' + b.H + ')'}, ${b.h} px, visibles ${b.prim.join(' ') || '—'}${b.more ? ', ⋯ → ' + b.sec.length + ' de plus (' + b.opened.h + ' px)' : ''}${b.geo ? ' — ' + b.geo.join(' ; ') : ''}`).join(' | '));
  }

  // ================= M-07 parcours complet sur téléphone (390 × 844) =================
  const steps = [], gIss = [];
  const chk = async where => { const g = await P.geo(); const is = geoIssues(g); if (is.length) gIss.push(where + ' : ' + is.join(' ; ')); };
  try {
    // Inférence
    await P.loadLLM(); await chk('LLM chargé');
    await setGen({ sample: true, temperature: 1, top_k: 0, top_p: 1, penalty: 1, max: 24, seed: 4242 });
    await page.fill('#prompt', 'Explain how a relay works in three simple sentences.');
    await page.tap('#run'); await page.waitForTimeout(400); await chk('génération en cours'); await P.shot('136-generation');
    await P.idle(); await page.waitForTimeout(300);
    const run = await P.ev(() => ({ n: R.outIds.length, end: R.end, chip: document.getElementById('devChip').textContent }));
    await chk('génération terminée'); await P.shot('137-fin-generation'); await P.shot('137-fin-generation-page', true);
    steps.push(`LLM (pack de test) chargé, ${run.n} IDs générés (fin : ${run.end}), puce « ${run.chip} »`);
    for (const f of ['openTelemetry', 'openEvents', 'openArch', 'openKV', 'openSelection', 'openTokenizer', 'openBench']) { await P.ev(f => window[f](), f); await page.waitForTimeout(300); await chk('fenêtre ' + f); if (f === 'openTelemetry') await P.shot('138-mesures'); await P.close(); }
    for (const t of ['guide', 'data', 'trace', 'limits']) { await P.ev(t => openAbout(t), t); await page.waitForTimeout(300); await chk('ⓘ ' + t); if (t === 'limits') await P.shot('139-limites'); await P.close(); }
    steps.push('7 inspecteurs et 4 onglets ⓘ en plein écran');
    // Encodeur
    await P.view('embed'); await P.ev(() => { importTarget = 'minilm'; encActive = 'minilm'; });
    await page.setInputFiles('#fileInput', MINI); await page.tap('#eBtnLoad'); await page.waitForFunction(() => E.phase === 'ready', null, { timeout: 120000 });
    await page.tap('#eRun'); await page.waitForTimeout(200); await page.waitForFunction(() => E.phase === 'ready', null, { timeout: 120000 }); await page.waitForTimeout(400);
    await chk('encodeur après calcul'); await P.shot('140-encodeur-page', true);
    steps.push('MiniLM réel chargé et calculé');
    // Index
    await P.view('index'); await page.setInputFiles('#xFileInput', CORPUS); await page.waitForFunction(() => !X.busy && X.docs.length === 3, null, { timeout: 120000 });
    await page.fill('#xQuery', 'How long is the warranty?'); await page.tap('#xSearch'); await page.waitForFunction(() => !X.busy, null, { timeout: 60000 }); await page.waitForTimeout(400);
    await chk('index après recherche'); await P.shot('141-index-page', true);
    steps.push('index de 3 documents, recherche');
    // RAG
    await P.view('infer'); await P.ev(() => { rag.on = true; Object.assign(rag, { k: 3, min: 0.2, budget: 400 }); renderAll(); });
    await page.fill('#prompt', 'How long is the warranty of the R-17 relay?'); await page.tap('#run'); await page.waitForTimeout(200); await P.idle();
    await chk('RAG'); await P.ev(() => { rag.on = false; renderAll(); });
    steps.push('génération avec RAG');
    // Outils
    await P.view('tools'); await page.tap('#tCall'); await page.waitForTimeout(600); await chk('outils après appel'); await P.shot('142-outils-page', true);
    steps.push('appel d\'outil');
    // Circuits
    await P.view('circuits');
    const circ = await P.ev(() => BUILTIN_CIRCUITS.map(c => c.id)); await P.ev(id => { CIR.sel = id; CIR.states = {}; renderAll(); }, circ[1]);
    await page.tap('#cRun'); await page.waitForTimeout(200); await page.waitForFunction(() => !CIR.running, null, { timeout: 180000 }); await page.waitForTimeout(300);
    const cm = await P.ev(() => { const w = document.getElementById('cSvgWrap'), s = document.getElementById('cSvg'); return { ww: w.clientWidth, sw: w.scrollWidth, svgW: Math.round(s.getBoundingClientRect().width), vb: s.getAttribute('viewBox'), done: Object.values(CIR.states || {}).filter(x => x === 'fait').length }; });
    await chk('circuit exécuté'); await page.locator('#cMap').scrollIntoViewIfNeeded(); await P.shot('143-circuit');
    await P.ev(() => { document.getElementById('cSvgWrap').scrollLeft = 400; }); await P.shot('143b-circuit-defile');
    steps.push(`circuit « ${circ[1]} » exécuté (${cm.done} composants faits) ; synoptique à l'échelle 1 (${cm.svgW} px, viewBox ${cm.vb}) dans un cadre de ${cm.ww} px qui défile`);
    // Exercices
    await P.view('exercises'); await P.ev(() => window.scrollTo(0, 0));
    await page.tap('.exItem[data-ex="m05-cache-kv"]'); await page.waitForTimeout(600);
    const exTop = await P.ev(() => Math.round(document.getElementById('exCard').getBoundingClientRect().top)); const exSel = await P.ev(() => EXS.sel); await P.ev(() => { EXS.sel = 'm02-premiere-consigne'; renderAll(); });
    await page.tap('#exRun'); await page.waitForTimeout(150); await page.waitForFunction(() => !EXS.running, null, { timeout: 300000 }); await page.waitForTimeout(300);
    await chk('exercice exécuté'); await P.shot('144-exercice'); await P.shot('144-exercice-page', true);
    steps.push(`exercice choisi dans la liste : « ${exSel} » choisi d'un doigt, sa consigne amenée en haut de l'écran (${exTop} px) ; « m02 » exécuté`);
  } catch (e) { steps.push('ARRÊT : ' + e.message.split('\n')[0]); }
  const stopped = steps.some(s => s.startsWith('ARRÊT'));
  rec('M-07 (parcours complet sur téléphone)', !stopped && gIss.length === 0 ? 'PASS' : 'FAIL', `${steps.join(' ; ')} ; contrôles de géométrie (débordement, cibles, texte, chevauchement) à chaque étape : ${gIss.length ? gIss.join(' | ') : 'aucun défaut'}`);

  // ================= M-08 anglais sur téléphone =================
  {
    await page.selectOption('#langSel', 'en-GB'); await page.waitForFunction(() => I18N.lang === 'en-GB');
    const iss = [];
    for (const v of VIEWS) { await P.view(v); const g = await P.geo(); const is = geoIssues(g); if (is.length) iss.push(v + ' : ' + is.join(' ; ')); }
    await P.view('infer'); await P.ev(() => window.scrollTo(0, 0)); await page.tap('#btnMenu'); await P.shot('145-en-menu'); const gm = await P.geo(); if (geoIssues(gm).length) iss.push('menu : ' + geoIssues(gm).join(' ; '));
    const tx = await P.ev(() => ({ menu: document.getElementById('btnMenu').title, fold: document.querySelector('.fold').title, more: document.querySelector('.more').title, chip: document.getElementById('devChip').title, set: getComputedStyle(document.getElementById('btnSettings'), '::after').content })); await page.tap('#btnMenu');
    const fr = Object.values(tx).filter(t => /[éèàù]|\b(ou|le|la|du|de|cette|cadre)\b/.test(t));
    rec('M-08 (téléphone en anglais)', iss.length === 0 && fr.length === 0 ? 'PASS' : 'FAIL', `7 vues + menu en en-GB à 390 px : ${iss.length ? iss.join(' | ') : 'aucun défaut de géométrie'} ; textes propres à la 1.3 : ☰ « ${tx.menu} », ▾ « ${tx.fold} », ⋯ « ${tx.more} », puce « ${tx.chip} », ⚙ dans le menu ${tx.set}`);
    await page.selectOption('#langSel', 'fr'); await page.waitForFunction(() => I18N.lang === 'fr');
  }
  rec('OFF-01 (hors ligne)', P.net.length === 0 ? 'PASS' : 'FAIL', `requêtes non locales pendant le parcours : ${P.net.length}`);
  rec('ERR (erreurs console)', P.errors.length === 0 ? 'PASS' : 'FAIL', `${P.errors.length} erreur${P.errors.length ? ' — ' + P.errors.slice(0, 3).join(' | ') : ''}`);
  await P.browser.close();

  // ================= M-09 GPU / CPU distincts sur téléphone =================
  {
    const state = Q => Q.ev(() => { const c = document.getElementById('devChip'), b = document.getElementById('cpuBox'); return { chip: c.textContent, dev: c.dataset.dev, title: c.title, chipBg: getComputedStyle(c).backgroundColor, chipBorder: getComputedStyle(c).borderTopColor, border: getComputedStyle(b).borderTopColor, ttl: document.getElementById('cpuTtl').textContent, meta: document.getElementById('cpuMeta').textContent, used: S.device?.used || null, adapter: S.device?.adapter ? (S.device.adapter.vendor + ' · ' + S.device.adapter.architecture + (S.device.adapter.fallback ? ' (logiciel)' : '')) : null }; });
    const seen = [];
    // A : navigateur sans WebGPU, GPU demandé → repli CPU
    const A = await open('nogpu'); await reset(A);
    await A.page.selectOption('#devSel', 'webgpu'); const pref = await state(A);
    await A.loadLLM(); const fb = await state(A); await A.page.evaluate(() => window.scrollTo(0, 0)); await A.shot('146-repli-cpu');
    await A.page.tap('#btnLoad'); await A.page.waitForFunction(() => !S.loaded); await A.page.selectOption('#devSel', 'wasm'); await A.loadLLM(); const cpu = await state(A); await A.shot('147-cpu');
    seen.push(...A.errors); await A.browser.close();
    // B : Chrome avec --enable-unsafe-webgpu (ici : adaptateur logiciel SwiftShader)
    const B = await open('gpu', { args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=swiftshader'] }); await reset(B);
    await B.page.selectOption('#devSel', 'webgpu'); await B.loadLLM(); const gpu = await state(B);
    let gpuRun = null;
    if (gpu.used === 'webgpu') { await B.ev(() => { Object.assign(gen, { sample: false, max: 12 }); renderAll(); }); await B.page.tap('#run'); await B.page.waitForTimeout(200); await B.idle(); gpuRun = await B.ev(() => R.outIds.length); }
    await B.page.evaluate(() => window.scrollTo(0, 0)); await B.shot('148-gpu');
    await B.page.locator('#cpuBox').scrollIntoViewIfNeeded(); await B.shot('148b-gpu-cadre');
    seen.push(...B.errors); await B.browser.close();
    const borders = new Set([fb.border, cpu.border, gpu.border]), chips = new Set([fb.chipBg + fb.chipBorder, cpu.chipBg + cpu.chipBorder, gpu.chipBg + gpu.chipBorder]);
    const ok = pref.dev === 'prefgpu' && fb.dev === 'fallback' && fb.used === 'wasm' && cpu.dev === 'cpu' && /^gpu/.test(gpu.dev) && gpu.used === 'webgpu' && borders.size === 3 && chips.size === 3 && /GPU/.test(gpu.ttl) && /CPU/.test(cpu.ttl) && seen.length === 0;
    rec('M-09 (GPU et CPU distincts sur téléphone)', ok ? 'PASS' : 'FAIL', `avant chargement, GPU choisi : « ${pref.chip} » (pointillé) ; sans WebGPU : « ${fb.chip} », cadre ${fb.border}, titre « ${fb.ttl} » ; CPU : « ${cpu.chip} », cadre ${cpu.border} ; WebGPU : « ${gpu.chip} » (adaptateur ${gpu.adapter}), cadre ${gpu.border}, titre « ${gpu.ttl} »${gpuRun != null ? ', ' + gpuRun + ' IDs générés' : ''} ; 3 couleurs de cadre distinctes : ${borders.size === 3}, 3 puces distinctes : ${chips.size === 3}${seen.length ? ' ; erreurs : ' + seen.slice(0, 2).join(' | ') : ''}`);
  }

  // ================= M-10 ordinateur inchangé (1.2 contre 1.3) =================
  {
    const diffs = []; let n = 0;
    const rects = Q => Q.ev(() => { const o = {}; for (const e of document.querySelectorAll('[id]')) { if (['devChip', 'btnMenu', 'cSvgWrap'].includes(e.id)) continue; const r = e.getBoundingClientRect(); o[e.id] = [r.left, r.top, r.width, r.height].map(x => Math.round(x * 10) / 10).join(','); } o['#hidden-13'] = [...document.querySelectorAll('#devChip,#btnMenu,.box>.fold,.bar>.more')].filter(e => getComputedStyle(e).display !== 'none').length; return o; });
    for (const vp of [{ width: 1366, height: 768 }, { width: 1700, height: 950 }, { width: 900, height: 700 }, { width: 700, height: 900 }]) {
      const A = await open('d12', { url: HTML12, vp, mobile: false }), B = await open('d13', { vp, mobile: false }); await reset(A); await reset(B);
      for (const v of VIEWS) {
        for (const Q of [A, B]) { await Q.page.click(`#modes button[data-mode=${v}]`); await Q.page.waitForTimeout(150); }
        const a = await rects(A), b = await rects(B); n += Object.keys(a).length;
        const d = Object.keys(a).filter(k => a[k] !== b[k]); if (d.length) diffs.push(vp.width + ' ' + v + ' : ' + d.slice(0, 5).map(k => k + ' ' + a[k] + ' ≠ ' + b[k]).join(', '));
      }
      if (vp.width === 1366) { await B.page.click('#modes button[data-mode=infer]'); await B.page.screenshot({ path: path.join(SHOTS, '149-ordinateur-1366.png') }); }
      await A.browser.close(); await B.browser.close();
    }
    rec('M-10 (affichage ordinateur inchangé)', diffs.length === 0 ? 'PASS' : 'FAIL', `1.2 et 1.3 ouvertes côte à côte, 7 vues × 1366, 1700, 900 et 700 px : position et taille de ${n} éléments comparées ; différences : ${diffs.length ? diffs.join(' | ') : 'aucune'} ; éléments de la 1.3 visibles au-dessus de 640 px : ${diffs.length ? '?' : '0'}`);
  }

  // ================= M-11 fichiers de langue 1.3 et compatibilité des fichiers faits pour la 1.2 =================
  {
    const Q = await open('lang', { mobile: false, vp: { width: 1366, height: 768 } });
    const en13 = JSON.parse(fs.readFileSync(path.join(LANG13, 'en-GB.json'), 'utf8')), fr13 = JSON.parse(fs.readFileSync(path.join(LANG13, 'fr.json'), 'utf8'));
    const en12 = JSON.parse(fs.readFileSync(path.join(LANG12, 'en-GB.json'), 'utf8')), added = JSON.parse(fs.readFileSync(path.join(LANG13, 'ajouts-1.3.json'), 'utf8'));
    const old = { ...en12, lang: 'eo', name: 'Esperanto (1.2)' };                                                      // fait pour la 1.2 : sans les clés 1.3
    const oldMiss = { ...en12, lang: 'eo', strings: { ...en12.strings } }; delete oldMiss.strings[Object.keys(oldMiss.strings)[5]];   // 1.2 incomplet
    const newMiss = { ...en13, lang: 'eo', strings: { ...en13.strings } }; delete newMiss.strings[added[0]];                       // 1.3 sans une clé 1.3
    const r = await Q.ev(([a, b, c]) => ({ old: I18N.check(a), oldMiss: I18N.check(b), newMiss: I18N.check(c), emb: JSON.stringify(NEXUS_LANGS.fr), embEn: JSON.stringify(NEXUS_LANGS['en-GB']), added: NEXUS_LANG_ADDED['1.3'] }), [old, oldMiss, newMiss]);
    const same = r.emb === JSON.stringify(fr13) && r.embEn === JSON.stringify(en13);
    const keysOk = Object.keys(fr13.strings).length === Object.keys(en13.strings).length && Object.keys(fr13.strings).every(k => k in en13.strings) && JSON.stringify(r.added) === JSON.stringify(added);
    rec('M-11 (fichiers de langue)', same && keysOk && r.old.length === 0 && r.oldMiss.length > 0 && r.newMiss.length > 0 ? 'PASS' : 'FAIL', `fr.json / en-GB.json 1.3 identiques aux langues intégrées : ${same} ; ${Object.keys(fr13.strings).length} clés dont ${added.length} ajoutées par la 1.3 ; fichier fait pour la 1.2 (sans les clés 1.3) : ${r.old.length ? 'REFUSÉ ' + r.old.join(' ; ') : 'accepté, textes 1.3 affichés en français'} ; fichier 1.2 incomplet : refusé (« ${r.oldMiss[0]} ») ; fichier 1.3 sans une clé 1.3 : refusé (« ${r.newMiss[0]} »)`);
    await Q.browser.close();
  }

  const c = s => results.filter(r => r.status === s).length;
  console.log(`\nRÉSUMÉ : ${c('PASS')} PASS, ${c('FAIL')} FAIL, ${c('NON EXÉCUTÉ')} NON EXÉCUTÉ`);
  fs.writeFileSync(path.join(DIR, 'recette130-results.json'), JSON.stringify(results, null, 1));
})().catch(e => { console.log('ÉCHEC DU SCRIPT : ' + e.stack); process.exit(1); });
