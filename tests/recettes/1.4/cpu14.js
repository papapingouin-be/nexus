const { chromium } = require('playwright'); const path = require('path');
const DIR = process.env.HOME + '/work/r'; const M = p => path.join(DIR, 'modelsdir', p);
const LLM = ['transformers.min.js', 'ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm'].map(M).concat(['config.json', 'tokenizer.json', 'tokenizer_config.json', 'generation_config.json', 'onnx/model_q4.onnx'].map(f => path.join(DIR, 'testpack_long', f)));
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const p = await b.newPage({ viewport: { width: 1366, height: 768 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + process.argv[2]); await p.waitForFunction(() => X.persist !== null);
  await p.selectOption('#devSel', 'wasm'); await p.setInputFiles('#fileInput', LLM); await p.click('#btnLoad');
  await p.waitForFunction(() => /PRÊT|ERREUR/.test(document.getElementById('phase').textContent), null, { timeout: 240000 });
  const st = await p.evaluate(() => ({ phase: document.getElementById('phase').textContent, dev: S.device, hint: document.getElementById('hint').textContent }));
  console.log('LOAD', JSON.stringify(st));
  if (!/PRÊT/.test(st.phase)) { await b.close(); return; }
  await p.evaluate(() => { Object.assign(gen, { sample: false, max: 20 }); saveGen(); renderAll(); });
  await p.fill('#prompt', 'Explain how a relay works.');
  await p.click('#run');
  await p.waitForFunction(() => /TERMINÉ|ERREUR/.test(document.getElementById('phase').textContent), null, { timeout: 240000 });
  console.log('RUN', await p.evaluate(() => JSON.stringify({ phase: document.getElementById('phase').textContent, end: R.end, n: R.outIds.length, text: R.text, dev: S.device.used })));
  console.log('ERRS', JSON.stringify(errs.slice(0, 5)));
  await b.close();
})().catch(e => { console.log('SCRIPT ERR', e.message.slice(0, 300)); process.exit(1); });
