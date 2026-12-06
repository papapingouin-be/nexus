const { chromium } = require('playwright'); const path = require('path');
const DIR = process.env.HOME + '/work/r'; const M = p => path.join(DIR, 'modelsdir', p);
const LLM = ['transformers.min.js', 'ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm'].map(M).concat(['config.json', 'tokenizer.json', 'tokenizer_config.json', 'generation_config.json', 'onnx/model_q4.onnx'].map(f => path.join(DIR, 'testpack_long', f)));
(async () => { const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' }); const p = await b.newPage({ viewport: { width: 1366, height: 768 } });
  await p.goto('file://' + process.argv[2]); await p.waitForFunction(() => X.persist !== null);
  await p.selectOption('#devSel', 'webgpu'); await p.setInputFiles('#fileInput', LLM); await p.click('#btnLoad');
  await p.waitForFunction(() => /PRÊT/.test(document.getElementById('phase').textContent), null, { timeout: 180000 });
  console.log(await p.evaluate(() => JSON.stringify(S.device)), await p.evaluate(() => document.getElementById('hint').textContent)); await b.close(); })();
