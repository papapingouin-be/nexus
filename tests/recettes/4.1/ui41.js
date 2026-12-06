// Chevauchements : rectangles rognés à la partie visible de la vue (elle défile) ; la barre d'actions sous la vue est comparée aussi.
// Contrôles d'affichage NEXUS 4.0 : chevauchements, débordements, téléphone, anglais (textes restés en français).
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const fs = require('fs');
const [file, profile, outDir] = process.argv.slice(2); fs.mkdirSync(outDir, {recursive: true});
const res = []; const ok = (id, pass, info = '') => { res.push([pass ? 'PASS' : 'FAIL', id, typeof info === 'string' ? info : JSON.stringify(info)]); console.log(pass ? 'PASS' : 'FAIL', id, pass ? '' : JSON.stringify(info).slice(0, 400)); };
const overlaps = view => { const root = document.getElementById(view); const vis = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.display !== 'none' && c.visibility !== 'hidden' && !e.closest('[hidden]'); };
  const sel = 'section.box, .bar, .rescol, .rflow, .epn, .emb, .rrow, .etc, .dtile, .drow, .dbn, .rfn, .stg, .cell';
  const els = [...root.querySelectorAll(sel), ...(root.nextElementSibling?.matches('.bar.infbar') ? [root.nextElementSibling] : [])].filter(vis), bad = [];
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const a = els[i], b = els[j]; if (a.contains(b) || b.contains(a)) continue;
    const V = root.getBoundingClientRect(), cl = (e, r) => root.contains(e) ? {left: r.left, right: r.right, top: Math.max(r.top, V.top, 0), bottom: Math.min(r.bottom, V.bottom, innerHeight)} : r, A = cl(a, a.getBoundingClientRect()), B = cl(b, b.getBoundingClientRect()); if (A.bottom <= A.top || B.bottom <= B.top) continue; const ix = Math.min(A.right, B.right) - Math.max(A.left, B.left), iy = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top);
    if (ix > 1 && iy > 1) bad.push((a.id || a.className.slice(0, 20)) + ' × ' + (b.id || b.className.slice(0, 20)) + ' ' + Math.round(ix) + 'x' + Math.round(iy)); }
  // texte qui déborde de sa boîte (titres et étiquettes)
  for (const e of root.querySelectorAll('.rrow, .etc, .epn, .rfn, .emb, .dbn, .dtile')) if (vis(e) && e.scrollWidth > e.clientWidth + 2) bad.push('déborde : ' + (e.id || e.className.slice(0, 20)) + ' ' + e.scrollWidth + '>' + e.clientWidth);
  if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('défilement horizontal de la page ' + document.documentElement.scrollWidth);
  return bad.slice(0, 30); };
const frenchLeft = sel => { const out = new Set(), W = /\b(le|la|les|des|du|une|aucun|aucune|avec|dans|pour|est|sont|non|cochée|collection\(s\)|passage\(s\)|sélectionné|chargé|prêt|disponible|vide|enregistr|bibliothèque|découpage|chevauchement|texte|caractères|outil|appel|proposé|recherche|étape|fichier|supprim|renommer|exporter|importer|réindexer|sauvegarde|vecteur)\b/i;
  for (const root of document.querySelectorAll(sel)) { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const t = n.nodeValue.trim(); if (!t || t.length < 3) continue; const el = n.parentElement; if (el.closest('code, pre, [data-i18n-off], select option, textarea, #dPrev, .dnm, .rck code, .psg')) continue; if (!el.offsetParent && el.tagName !== 'OPTION') continue; if (W.test(t) && /[a-zà-ÿ]/i.test(t)) out.add(t.slice(0, 140)); } }
  return [...out]; };
(async () => {
  const errs = [];
  const confs = [['bureau-1366', 1366, 900, false, 'fr'], ['bureau-1700', 1700, 1000, false, 'fr'], ['bureau-1000', 1000, 760, false, 'fr'], ['tel-390', 390, 844, true, 'fr'], ['bureau-1366-en', 1366, 900, false, 'en-GB'], ['tel-390-en', 390, 844, true, 'en-GB']];
  const untranslated = new Set();
  for (const [name, w, h, mob, lang] of confs) {
    fs.rmSync('/tmp/nxui', {recursive: true, force: true}); fs.cpSync(profile, '/tmp/nxui', {recursive: true});
    const ctx = await chromium.launchPersistentContext('/tmp/nxui', {executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], viewport: {width: w, height: h}, isMobile: mob, hasTouch: mob, deviceScaleFactor: mob ? 2 : 1});
    await ctx.addInitScript(l => { localStorage.setItem('nexus.wizard.off', '1'); localStorage.setItem('nexus.lang', l); }, lang);
    const p = ctx.pages()[0]; p.on('pageerror', e => errs.push(name + ' : ' + e.message));
    await p.goto('file://' + file); await p.waitForFunction(() => X.persist !== null); await p.waitForTimeout(800); await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    if (!await p.evaluate(() => DOCS.length)) { await p.evaluate(() => docAdd(EXAMPLE_CORPUS.map(d => ({name: d.name, raw: d.text})))); await p.waitForFunction(() => DOCS.every(d => d.state === 'ready')); }
    await p.evaluate(() => { const c = X.cols.find(x => x.name === 'Électrotechnique'); if (c) { REXP.add(c.id); EEXP.add(c.id); X.sel = colDocs(c.id)[0]?.id || null; } RF = {no: 3, stage: 'done', qc: 54, qT: 18, embMs: 19, dim: 384, cols: ['Électrotechnique'], n: 4, searchMs: 3.2, cand: 3, inc: 1, used: 348, budget: 400}; renderAll(); });   // RF : état final réel relevé en C-11 (affichage seulement)
    for (const v of ['infer', 'docs', 'embed']) {
      await p.click('[data-mode=' + v + ']'); await p.waitForTimeout(350);
      if (v === 'docs') await p.evaluate(() => { DQ.sel = DOCS[0]?.id; renderDocs(); });
      if (v === 'embed') { await p.evaluate(() => { EMB_DST = 'index'; EMB_SEL.add(DOCS[0].id); renderAll(); }); await p.waitForTimeout(200); }
      const view = {infer: 'viewInfer', docs: 'viewDoc', embed: 'viewEmb'}[v];
      for (const pos of ['haut', 'bas']) {
        await p.evaluate(([vw, ps, m]) => { const el = document.getElementById(vw); if (m) window.scrollTo(0, ps === 'haut' ? 0 : 1e6); else el.scrollTop = ps === 'haut' ? 0 : 1e6; }, [view, pos, mob]); await p.waitForTimeout(250);
        const o = await p.evaluate(overlaps, view); ok(name + ' ' + v + ' (' + pos + ') : aucun chevauchement ni débordement', !o.length, o);
        await p.screenshot({path: outDir + '/' + name + '-' + v + '-' + pos + '.png'});
        if (mob && v === 'infer') break;
      }
      if (v === 'infer' && !mob) await (await p.$('#memBox')).screenshot({path: outDir + '/' + name + '-carte-ressources.png'});
      if (lang !== 'fr') (await p.evaluate(frenchLeft, v === 'infer' ? '#memBox' : '#' + view)).forEach(t => untranslated.add(v + ' | ' + t));
    }
    if (lang !== 'fr') { await p.click('[data-mode=infer]'); const c = await p.evaluate(() => X.cols.find(x => x.name === 'Électrotechnique')?.id); if (c) { await p.click('[data-rinfo="' + c + '"]'); await p.waitForTimeout(200); (await p.evaluate(frenchLeft, '#modalBody')).forEach(t => untranslated.add('popup | ' + t)); await p.screenshot({path: outDir + '/' + name + '-popup-collection.png'}); await p.evaluate(() => $('modal').close()); }
      await p.click('[data-tinfo=calculator]'); await p.waitForTimeout(200); (await p.evaluate(frenchLeft, '#modalBody')).forEach(t => untranslated.add('popup outil | ' + t)); await p.evaluate(() => $('modal').close()); }
    await ctx.close();
  }
  ok('aucune erreur JavaScript', !errs.length, errs);
  fs.writeFileSync(outDir + '/non-traduit.txt', [...untranslated].join('\n'));
  ok('anglais : aucun texte resté en français dans les nouvelles cartes', !untranslated.size, [...untranslated].slice(0, 60));
  fs.writeFileSync(outDir + '/resultats.txt', res.map(r => r.join(' · ')).join('\n') + '\n\n' + res.filter(r => r[0] === 'PASS').length + ' PASS / ' + res.filter(r => r[0] === 'FAIL').length + ' FAIL\n');
  console.log(res.filter(r => r[0] === 'PASS').length + ' PASS / ' + res.filter(r => r[0] === 'FAIL').length + ' FAIL');
})();
