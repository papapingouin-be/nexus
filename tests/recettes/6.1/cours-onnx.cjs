/* node tests/recettes/6.1/cours-onnx.cjs DOSSIER_DES_MODELES [HTML]
   Utilise uniquement les fichiers du runtime, du pack smol et du sous-dossier e5small. */
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
(async () => {
  const root = path.resolve(process.argv[2]);
  const url = pathToFileURL(path.resolve(process.argv[3] || 'dist/nexus-v6.1-scenarios.html')).href;
  const browser = await chromium.launch({channel:process.env.NEXUS_CHROME || 'chrome',headless:true});
  const page = await browser.newPage({viewport:{width:1440,height:940}});
  const errors = [], traffic = [];
  page.on('pageerror', e => { errors.push(e.message); console.error(e.stack); });
  page.on('console', m=> {if(m.type()==='error') console.error(m.text().slice(0,200));});
  page.setDefaultTimeout(15000);
  const click = q => page.locator(q).click();
  try {
    await page.route(/^https?:/, r=>{traffic.push(r.request().url());return r.abort();});
    await page.goto(url);
    await click('#wzCourse'); await click('#lessonDemo');
    await page.waitForFunction(()=>courseReady());
    await page.selectOption('#courseMode','sense');
    await page.setInputFiles('#fileInput',[
      'transformers.min.js','ort-wasm-simd-threaded.jsep.mjs','ort-wasm-simd-threaded.jsep.wasm',
      'config.json','tokenizer.json','tokenizer_config.json','generation_config.json','model_q4.onnx'
    ].map(n=>path.join(root,n)));
    await page.evaluate(()=> {importTarget='e5small';});
    await page.setInputFiles('#fileInput',['config.json','tokenizer.json','tokenizer_config.json','model_quantized.onnx'].map(n=>path.join(root,'e5small',n)));
    assert.deepEqual(await page.evaluate(()=>['e5small','smol'].map(id=>missingFor(packById(id)))),[[],[]]);
    await click('#courseAdd');
    await page.evaluate(()=>mmLoad(mmTask('enc')));
    await page.waitForFunction(()=>['ready','error'].includes(E.phase),undefined,{timeout:185000});
    assert.equal(await page.evaluate(()=>E.phase),'ready');
    console.log('E5',await page.evaluate(()=>[E.loaded,E.info.dim,E.info.dtype,E.dev]));
    await click('#navGroups [data-group="kno"]');
    await click('#courseAdd');
    await page.waitForFunction(()=>!COURSE.pending && !X.busy, undefined,{timeout:300000});
    assert(await page.evaluate(()=>X.chunks.length>1));
    await page.fill('#courseQ','Quelle est la fréquence du diapason en hertz ?');
    await click('#courseSearch');
    await page.waitForFunction(()=>!COURSE.pending,undefined,{timeout:60000});
    const result = await page.evaluate(()=>COURSE.result.cand.map(x=>[x.n,x.s,x.text.includes('440')]));
    console.log('Candidats · §, cosinus, contient 440', result);
    assert(result.some(x=>x[2]));
    await page.evaluate(()=>{switchView('infer');});
    await click('[data-outmode="vecteur"]');
    await click('#navGroups [data-group="kno"]');
    await click('#courseMap');
    assert.equal(await page.evaluate(()=>VL.rows[0].embedding.length),384);
    await click('#nxRoute [data-nx-view="docs"]');
    await click('#courseGenerate');
    await page.evaluate(()=>{gen.max=20;gen.sample=false;gen.anim=false;gen.history=true;loadModelNow();});
    await page.waitForFunction(()=>['ready','error'].includes(S.phase),undefined,{timeout:185000});
    assert.equal(await page.evaluate(()=>S.phase),'ready');
    console.log('SmolLM2',await page.evaluate(()=>[S.loaded,S.device.used,S.arch.layers,S.limit]));
    await click('#navGroups [data-group="kno"]');
    await click('#courseGenerate');
    await page.waitForFunction(()=>!!R?.end,undefined,{timeout:300000});
    assert(await page.locator('#output').isVisible());
    assert(!await page.locator('#vectorPanel').isVisible());
    const first = await page.evaluate(()=>({end:R.end,answer:R.text,used:R.rag?.composed?.used,inc:R.rag?.composed?.inc.length,sent:R.sent?.at(-1).content.includes('440'),tokens:R.promptIds.length}));
    console.log('Génération avec E5',first);
    assert(first.sent && first.inc && first.tokens && first.answer);
    await click('#navGroups [data-group="kno"]');
    await page.selectOption('#courseMode','words');
    await page.evaluate(()=> { rag.k=1; gen.max=12; renderCourse(); });
    await page.fill('#courseQ','Quelle est la fréquence du diapason ?');
    await click('#courseSearch');
    await click('#courseGenerate');
    await page.waitForFunction(()=>R?.no===2 && !!R.end,undefined,{timeout:300000});
    const second = await page.evaluate(()=>({end:R.end,answer:R.text,history:R.injN,lexical:R.rag?.lexical,inc:R.rag?.composed?.inc.length,historySeen:R.sent.some(m=>m.role==='assistant' && m.content===S.history[1].content)}));
    console.log('Génération avec TF-IDF et historique',second);
    assert(second.lexical && second.inc && second.history===2 && second.historySeen);
    await click('#nxRoute [data-nx-view="history"]');
    await click('#historyActual');
    assert.match(await page.locator('#modalBody').innerText(),/question précédente/);
    assert.deepEqual(errors,[]); assert.deepEqual(traffic,[]);
    console.log('OK · modèles réels et aucun appel HTTP');
  } catch(e) {
    console.error(await page.evaluate(()=>({view:S.view,enc:E.phase,encErr:E.err,llm:S.phase,hint:$('hint').textContent,course:$('courseStatus').textContent,docCount:X.chunks.length,run:R?.end, step:R?.outIds.length})).catch(()=>null));
    throw e;
  } finally {await browser.close();}
})().catch(err=>{console.error(err); process.exitCode=1;});
