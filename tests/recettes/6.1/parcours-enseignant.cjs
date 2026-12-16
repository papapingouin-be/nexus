/* node tests/recettes/6.1/parcours-enseignant.cjs [HTML]
   Chrome et Playwright. Profil temporaire, toutes les requêtes HTTP bloquées. */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

(async () => {
  const browser = await chromium.launch({channel:process.env.NEXUS_CHROME || 'chrome', headless:true});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:900}});
    const url = pathToFileURL(path.resolve(process.argv[2] || 'docs/index.html')).href;
    const errors = [], calls = [];
    page.setDefaultTimeout(10000);
    page.on('pageerror', err => { errors.push(err.message); console.error(err.stack); });
    await page.route(/^https?:/, route => { calls.push(route.request().url()); return route.abort(); });
    page.on('dialog', d => d.accept());
    const click = q => page.locator(q).click();
    const value = q => page.locator(q).innerText();
    const view = v => page.evaluate(v => document.querySelector('[data-mode="'+v+'"]').click(),v);
    await page.goto(url);
    await click('#wzCourse');
    const folderResult = await page.evaluate(async () => {
      const fixture = (name, value) => {
        const f = new File([value],name.split('/').pop());
        Object.defineProperty(f,'webkitRelativePath',{value:'ia/'+name}); return f;
      };
      importFiles([fixture('transformers.min.js','fixture'),fixture('config.json','LLM'),
        fixture('e5small/config.json','E5'),fixture('smol360/config.json','360'),
        fixture('autre/config.json','ignorer')], 'e5small');
      const values = await Promise.all(['smol','e5small','smol360'].map(id=>fileOf(packById(id),'config.json').text()));
      rootFiles.clear(); subFiles.clear(); return values;
    });
    assert.deepEqual(folderResult,['LLM','E5','360']);
    await click('#tryLesson');
    await page.waitForFunction(() => courseReady());
    await click('#courseSearch');
    assert.match(await value('#courseHits'), /440 Hz/);
    const score = await page.evaluate(() => COURSE.result.cand[0].s);
    assert(score>0 && score<=1);
    await click('#courseMap');
    assert.equal(await page.evaluate(() => vlExportObj().terms.length === VL.rows[0].embedding.length), true);
    await page.waitForFunction(() => VL.screen.length > 1);
    assert.match(await value('#courseWeights'), /frequence/);
    const cosine = await page.evaluate(() => vlScore(VL.q.last.qv, VL.rows[VL.sel].embedding, 'cos'));
    assert(Math.abs(cosine - score)<1e-6);
    await click('#vlList button:first-child');
    await click('#vlNear');
    const testPca = await page.evaluate(() => {
      const axes = vlPca([[1,0,0],[0,1,0],[0,0,1],[0,0,0]].map(embedding => ({embedding})));
      return [axes.variance, axes.variance2, axes.project([0,0,0])];
    });
    assert(testPca[0]>99.99 && testPca[1]<99 && testPca[2].length===3);
    assert(await page.locator('#vlNeighbors button').count()>0);
    await view('docs');
    await page.fill('#courseQ','extraterrestre');
    await click('#courseSearch');
    assert.equal(await page.locator('#courseGenerate').isDisabled(),true);
    await click('[data-dsrc="paste"]:visible >> nth=0');
    await page.fill('#dpName','<b>Essai</b>.txt');
    await page.fill('#dpText','Un autre chapitre décrit les orbites planétaires.');
    await click('#dpGo');
    await page.waitForFunction(() => courseReady() && courseDoc().text.includes('orbites'));
    assert.equal(await page.locator('#courseName b').count(),0);
    await page.fill('#courseQ','fréquence');
    await click('#courseSearch');
    assert.equal(await page.evaluate(() => COURSE.result.cand.length),0);
    await page.reload();
    await page.waitForFunction(() => DOCS.length===2);
    await page.evaluate(() => { if ($('wizard').open) wzClose(); });
    await page.evaluate(() => { localStorage.setItem('nexus.wizard.v22','1'); });
    await page.waitForTimeout(500);
    await page.evaluate(() => { if ($('wizard').open) wzClose(); });
    console.log('OK · bibliothèque, persistance, portée, recherche, carte 3D et cosinus');
    await view('history');
    await page.evaluate(() => {
      gen.history = true;
      S.history = [{role:'user',content:'Question A'}, {role:'assistant',content:'Réponse B'}];
      histCfg.inject = true; histCfg.mode = 'none'; renderAll();
    });
    await click('#hm-count');
    await page.fill('#hVal','0'); await page.locator('#hVal').press('Tab');
    assert.equal(await page.evaluate(() => histPrepared().length),0);
    await click('#hm-none'); await click('[data-hsend="0"]');
    assert.deepEqual(await page.evaluate(() => histPrepared().map(m=>m.content)),['Réponse B']);
    await click('#hInj');
    assert.equal(await page.evaluate(() => histPrepared().length),0);
    await click('#hInj');
    await click('#hMem'); await click('#hNew'); await click('[data-recall="0"]');
    assert.equal(await page.evaluate(() => S.history.length),2);
    assert.deepEqual(await page.evaluate(() => histPrepared().map(m=>m.content)),['Réponse B']);
    await click('[data-hsend="0"]');
    await click('#historyEnabled'); await click('#historyEnabled');
    assert.equal(await page.evaluate(() => histPrepared().length),2);
    await click('[data-forget="0"]');
    console.log('OK · filtres, pause, copies et reprise de l’historique');

    // Les sept ressources du dépôt sont utilisées telles quelles, avec leurs empreintes.
    await view('docs');
    await click('#courseBudget');
    await page.fill('#rK','2'); await click('#courseSave');
    assert.equal(await page.evaluate(()=>rag.k),2);
    await click('#courseTools');
    const folder = path.resolve('outils/documentaires-3.7');
    await page.setInputFiles('#toolInput',fs.readdirSync(folder).map(f=>path.join(folder,f)));
    await page.waitForFunction(() => ['pdf','ocr'].every(t=>DTS[t].state==='verified' || DTS[t].err));
    assert.deepEqual(await page.evaluate(() => [DTS.pdf.state,DTS.ocr.state,DTS.pdf.err,DTS.ocr.err]),['verified','verified','','']);
    await click('[data-reader-start="pdf"]');
    await page.waitForFunction(() => toolActive('pdf'));
    await click('[data-reader-start="ocr"]');
    await page.waitForFunction(() => toolActive('ocr') || DTS.ocr.err,undefined,{timeout:35000});
    assert.equal(await page.evaluate(() => DTS.ocr.err),'');
    await click('#modalClose');
    const source = await browser.newPage();
    await source.setContent('<p>Test de lecture du chapitre sur les planètes.</p>');
    const pdf = await source.pdf();
    const png = await source.evaluate(() => {
      const c = document.createElement('canvas'); c.width=960; c.height=190;
      const ctx = c.getContext('2d'); ctx.fillStyle='white'; ctx.fillRect(0,0,960,190);
      ctx.font='64px Arial'; ctx.fillStyle='black'; ctx.fillText('PHYSIQUE 440 HERTZ',40,110);
      return c.toDataURL();
    });
    await source.setContent('<img width="690" src="'+png+'">');
    const scan = await source.pdf();
    await source.close();
    await view('docs');
    await page.setInputFiles('#dFileInput',[
      {name:'texte.pdf', mimeType:'application/pdf',buffer:pdf},
      {name:'photo.png', mimeType:'image/png',buffer:Buffer.from(png.split(',')[1],'base64')},
      {name:'scan.pdf', mimeType:'application/pdf',buffer:scan}
    ]);
    await page.waitForFunction(() => DOCS.length===5 && !DQ.busy, undefined,{timeout:45000});
    const texts = await page.evaluate(() => DOCS.slice(-3).map(d=>d.err || d.text));
    assert.match(texts[0],/chapitre/);
    assert.match(texts[1],/440/); assert.match(texts[2],/440/);
    console.log('OK · PDF natif, PNG et PDF scanné avec PDF.js et Tesseract réels');
    // Doubles déterministes seulement aux frontières des deux modèles.
    await page.evaluate(() => {
      E.loaded = 'minilm'; E.phase = 'ready';
      E.info = {pack:'minilm',name:'test',dim:3,sha:'a'.repeat(64),weight:'fixture',dtype:'q8'};
      encEmbed = async texts => texts.map(t => ({vec:Float32Array.from(/440/.test(t) ? [1,0,0] : [0,1,0]),T:3,Tfull:3}));
      renderAll();
    });
    await page.fill('#courseQ','440'); await click('#courseSearch');
    assert.equal(await page.evaluate(()=>COURSE.result.cand.length),1);
    await page.selectOption('#courseMode','sense');
    await click('#courseNew'); await page.fill('#courseNewName','Physique'); await click('#courseCreate');
    await click('#courseAdd');
    await page.waitForFunction(()=> !COURSE.pending && colDocs(EMB_COL).length===1);
    await click('#courseAdd');
    await page.waitForFunction(()=> !COURSE.pending);
    assert.equal(await page.evaluate(()=>X.docs.length),1);
    await page.fill('#courseQ','440'); await click('#courseSearch');
    await page.waitForFunction(()=>COURSE.result?.cand.length===1);
    assert.equal(await page.evaluate(()=>COURSE.result.cand[0].doc),'scan.pdf');
    await page.evaluate(()=> {
      S.phase='ready'; S.loaded=activeId; S.device={used:'wasm',requested:'wasm'}; S.limit=2048; setHarness(true);
      S.arch={layers:2,hidden:24,heads:2,kvHeads:2,headDim:12,inter:64,vocab:512};
      worker={postMessage:m=>{if(m.type==='run') window.lastSent=m;}};
      renderAll();
    });
    await page.selectOption('#courseTask',{label:'Quiz et corrigé'});
    await click('#courseGenerate');
    await page.waitForFunction(()=> window.lastSent?.rag);
    assert.equal(await page.evaluate(()=>lastSent.rag.history.length),2);
    assert.match(await page.evaluate(()=>lastSent.rag.instruction), /trois questions/);
    await page.evaluate(()=> {
      altComposeRag(lastSent.rag,2048,128,{onmessage:e=>onRagComposed(e.data)});
      S.phase='ready';
    });
    assert.deepEqual(await page.evaluate(()=>R.sent.filter(x=>x.role!=='system').slice(0,-1).map(x=>x.content)),['Question A','Réponse B']);
    assert.match(await page.evaluate(()=>R.sent.at(-1).content),/440/);
    await page.evaluate(()=> {R.end='EOS';R.text='Réponse [9]';renderRag();});
    assert.match(await value('#courseCheck'),/inconnue/);
    await click('#courseCheck');
    assert.match(await value('#modalBody'),/440/);
    await click('#modalClose');
    assert.equal(await page.evaluate(()=>courseCitations({...R,text:'Réponse [1]'}).warn),false);
    console.log('OK · index, doublons, requête et contexte RAG avec doubles des modèles');
    await page.reload();
    await page.waitForFunction(()=>X.chunks.length===1);
    for(const width of [1440,1024,390]) {
      await page.setViewportSize({width,height:900});
      const modes = await page.locator('#modes button').evaluateAll(bs=>bs.map(b=>b.dataset.mode));
      for(const v of modes) {
        await view(v);
        const info = await page.evaluate(()=> {
          const mains = document.querySelectorAll('main:not([hidden])');
          return [S.view,mains.length,mains[0].scrollWidth-mains[0].clientWidth,document.body.scrollWidth-innerWidth];
        });
        assert.equal(info[0],v); assert.equal(info[1],1);
        assert(info[2]<=2 && info[3]<=2, 'Débordement '+width+' '+JSON.stringify(info));
      }
    }
    await view('moodle');
    assert.equal(await page.locator('#viewMoodle input, #viewMoodle form').count(),0);
    assert.deepEqual(errors,[]); assert.deepEqual(calls,[]);
    console.log('OK · toutes les vues aux 3 largeurs, Moodle purement illustratif, aucun appel HTTP');
  } finally { await browser.close(); }
})().catch(err=>{console.error(err); process.exitCode=1;});
