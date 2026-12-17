/* node tests/recettes/6.1/sorties.cjs [DOSSIER_DES_MODELES] [HTML]
   Chrome et Playwright. Le dossier facultatif ajoute le calcul réel par E5-small. */
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

(async () => {
  const [, , root, file = 'docs/index.html'] = process.argv;
  const browser = await chromium.launch({channel:process.env.NEXUS_CHROME || 'chrome',headless:true});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:900}});
    const errors = [];
    page.setDefaultTimeout(25000);
    page.on('pageerror', e => { errors.push(e.message); console.error(e.stack); });
    await page.route(/^https?:/, r => { errors.push(r.request().url()); return r.abort(); });
    const click = q => page.locator(q).click();
    const visible = q => page.locator(q).isVisible();
    const task = async id => {
      await click('[data-mode="models"]');
      await click('.mm-type:has([value="'+id+'"])');
      await click('[data-mode="infer"]');
    };
    const mode = id => click('[data-outmode="'+id+'"]');
    const only = async id => {
      const shown = await page.evaluate(() => [...document.querySelectorAll('#output,.resultPanel')].filter(el=>el.offsetWidth).map(el=>el.id));
      assert.deepEqual(shown,[id]);
      for (const q of ['#memBox','#capBox','#insBox','#asmRow','#cpuBox','#situPill','#jumpCompute']) {
        assert(await visible(q),id+' · carte ou raccourci absent '+q);
      }
      for (const q of ['#decBar','#metrics']) assert.equal(await visible(q),id==='output',q);
      assert.equal(await visible('#srcLine'),false);
      assert.equal(await visible('#courseCheck'),false);
    };
    await page.goto(pathToFileURL(path.resolve(file)).href);
    await click('#wzX');
    await click('[data-mode="infer"]');
    assert.equal(await page.locator('#prefsBox').count(),0);
    await page.evaluate(()=>{S.history=[{role:'user',content:'À garder'}];renderAll();});
    await click('#situPill');
    for (const k of [3,1,2,4]) {
      await click('[data-situ="'+k+'"]');
      assert.deepEqual(await page.evaluate(()=>[situLevel(),S.history[0]?.content]),[k,'À garder']);
    }
    assert(await page.isDisabled('[data-situ="6"]'));
    await page.keyboard.press('Escape');
    await only('output');
    console.log('OK · changement de recette et conservation des échanges');

    await click('[data-mode="models"]');
    await click('.mm-type:has([value="enc"])');
    await click('.mm-model:has([value=""])');
    assert.equal(await page.evaluate(()=>encActive),'');
    await click('[data-mode="infer"]');
    await only('vectorPanel');
    assert(await page.isDisabled('#run'));
    assert(await visible('#runConfig'));
    await click('#runConfig');
    assert(await page.locator('[name=mmModel][value=""]').isChecked());
    await click('[data-mode="infer"]');
    await mode('image');
    await only('imgPanel');
    assert(await page.isDisabled('#run'));
    await click('[data-outsub=vectorielle]');
    await only('svgPanel');
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" onload="bad()" viewBox="0 0 80 40"><circle cx="40" cy="20" r="15" fill="teal"/></svg>';
    await page.fill('#prompt',svg);
    await page.press('#prompt','Control+Enter');
    await page.waitForFunction(()=>$('svgOut').querySelector('img')?.naturalWidth);
    assert(await visible('#svgOut pre'));
    assert(!await visible('#svgGuideRow'));
    assert.deepEqual(await page.evaluate(()=>svgConstraints('Dessine un carré rouge au centre.')),
      {tags:['rect'],fills:['red'],centered:true,square:true});
    assert(await visible('#svgOut button'));
    assert(!/onload/.test(await page.textContent('#svgOut pre')));
    for (const width of [1440,820,390]) {
      await page.setViewportSize({width,height:900});
      await only('svgPanel');
      assert(await page.evaluate(()=>['inBox','outBox','viewInfer'].every(id=>$(id).scrollWidth<=$(id).clientWidth+1)),String(width));
    }
    await page.setViewportSize({width:1440,height:900});
    const checkGenerated = text => page.evaluate(text=>{
      const prev = R;
      try { R = {svg:true,text}; return svgAuto(); }
      finally { R = prev; }
    },text);
    const html = '<div class="square"><img src="https://example.invalid/sans_serif.png" width=100><h1>Santos</h1><a href="mailto:<EMAIL>"><ul><li>Pedro';
    for (const invalid of [html, '<svg><div>HTML</div></svg>', '<svg><foreignObject>HTML</foreignObject></svg>', '<svg><circle>']) {
      assert.equal(await checkGenerated(invalid),'');
      assert.equal(await page.locator('#svgOut>*').count(),0);
      assert(!/Santos|Pedro|example\.invalid/.test(await page.textContent('#svgPanel')));
    }
    const repaired = await checkGenerated('<svg><rect x="10" width="8" height="8" fill="red"></svg>');
    assert(repaired.includes('<rect x="10" width="8" height="8" fill="red"/>'));
    assert.match(await page.textContent('#svgInfo'),/refermé/);
    const clean = await checkGenerated('Voici le résultat\n~~~xml\n<svg viewBox="0 0 10 10"><rect width="8" height="8" fill="red"/></svg>\n~~~');
    assert.match(clean,/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" .*<\/svg>$/);
    assert.equal(await page.textContent('#svgOut pre'),clean);
    await page.evaluate(()=>{
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copiedSvg=text;}}});
    });
    await click('#svgOut button');
    assert.equal(await page.evaluate(()=>window.copiedSvg),clean);
    assert.equal(await page.evaluate(()=>decodeURIComponent($('svgOut').querySelector('a').href.split(',')[1])),clean);
    await page.fill('#prompt','<svg xmlns="http://www.w3.org/2000/svg"><g>');
    await click('#run');
    assert.equal(await page.locator('#svgOut img').count(),0);
    assert.match(await page.textContent('#svgInfo'),/impossible/);
    await mode('son');
    await only('audioPanel');
    assert(await page.isDisabled('#run'));
    assert(!await visible('#readReply'));
    await mode('texte');
    await only('output');
    assert(await visible('#cpuBox'));
    console.log('OK · Aucun, SVG local et invalide, panneaux exclusifs, trois largeurs');

    // Vérifier le routage indépendamment de la disponibilité des gros modèles spécialisés.
    for (const [id,panel] of [['stt','mediaTextPanel'],['vis','mediaTextPanel'],['tts','audioPanel'],['img','imgPanel']]) {
      await task(id);
      await only(panel);
      assert(await page.isDisabled('#run'));
      assert.equal(await visible('#prompt'),!['stt','vis'].includes(id));
      assert(await visible('#runConfig'));
    }
    // La transcription et la description rendent du texte sans lancer de LLM.
    await page.evaluate(()=>{
      for (const id of ['vis','stt']) {
        const st = SPEC[id];
        st.phase='ready';
        st.w={postMessage:()=>{
          st.phase='ready';
          st.pending.res({text:id==='vis'?'Une image':'Une phrase',ms:2});
          st.pending=null;
        }};
      }
      outputForTask('vis'); renderAll();
    });
    const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+X2NDWQAAAABJRU5ErkJggg==','base64');
    await page.setInputFiles('#visFile',{name:'test.png',mimeType:'image/png',buffer:pixel});
    await click('#run');
    assert.equal(await page.textContent('#mediaTextPanel'),'Une image');
    await only('mediaTextPanel');
    await page.evaluate(async ()=>{
      outputForTask('stt'); renderAll();
      await sttFromBlob(wavBlob(new Float32Array(1600),16000),'test.wav');
    });
    assert.equal(await page.textContent('#mediaTextPanel'),'Une phrase');
    await only('mediaTextPanel');
    assert.equal(await page.evaluate(()=>R),null);
    await page.evaluate(()=>{
      for(const id of ['vis','stt']) { SPEC[id].phase='idle'; SPEC[id].w=null; }
      outputForTask('img'); renderAll();
    });
    await page.fill('#prompt','Une pomme');
    await page.evaluate(()=>{
      IMG.phase='ready';
      IMG.w={postMessage:msg=>{
        if(msg.prompt!=='Une pomme') throw Error('Saisie incorrecte');
        IMG.phase='ready';
        IMG.pending.res({blob:new Blob([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+X2NDWQAAAABJRU5ErkJggg=='),c=>c.charCodeAt(0))],{type:'image/png'}),ms:3});
        IMG.pending=null;
      }};
      renderAll();
    });
    await click('#run');
    assert(await visible('#imgGallery a[download]'));
    await page.evaluate(()=>{
      IMG.phase='idle'; IMG.w=null;
      SPEC.tts.phase='ready';
      SPEC.tts.w={postMessage:msg=>{
        if(msg.text!=='Une pomme') throw Error('Saisie incorrecte');
        SPEC.tts.phase='ready';
        SPEC.tts.pending.res({audio:new Float32Array(400),sr:16000,ms:2});
        SPEC.tts.pending=null;
      }};
      renderAll();
    });
    await mode('son');
    await click('#run');
    await only('audioPanel');
    assert(await visible('#ttsPlayer audio'));
    await click('#clear');
    assert(!await visible('#ttsPlayer audio'));
    await page.evaluate(()=>{SPEC.tts.phase='idle'; SPEC.tts.w=null;renderAll();});
    await mode('image');
    await click('#clear');
    assert(!await visible('#imgGallery a'));
    assert.equal(await page.evaluate(()=>S.history[0]?.content),'À garder');
    console.log('OK · six transformations et résultats vision, parole, PNG et voix avec doubles de test');

    if (root) {
      await click('[data-mode=models]');
      await click('.mm-type:has([value="enc"])');
      const files = list => list.map(n=>path.join(root,n));
      await page.setInputFiles('#fileInput',files(['transformers.min.js','ort-wasm-simd-threaded.jsep.mjs','ort-wasm-simd-threaded.jsep.wasm']));
      await page.evaluate(()=>{importTarget='e5small';});
      await page.setInputFiles('#fileInput',files(['config.json','tokenizer.json','tokenizer_config.json','model_quantized.onnx'].map(n=>'e5small/'+n)));
      await page.locator('.mm-model:has([value="e5small"])').waitFor();
      assert.equal(await page.evaluate(()=>encActive),'');
      await click('.mm-model:has([value="e5small"])');
      await click('[data-mmact=load]');
      await page.waitForFunction(()=>['ready','error'].includes(E.phase),undefined,{timeout:185000});
      assert.equal(await page.evaluate(()=>E.phase),'ready');
      await click('[data-mmgo=infer]');
      await only('vectorPanel');
      await page.fill('#prompt','');
      assert(await page.isDisabled('#run'));
      await page.fill('#prompt','La lumière permet la photosynthèse.');
      assert(!await page.isDisabled('#run'));
      await page.evaluate(()=>{EMB_DST='index';});
      await click('#run');
      await page.waitForFunction(()=>E.phase==='ready');
      assert.match(await page.innerText('#vectorResult'),/384 dimensions/);
      assert.equal(await page.locator('#vectorResult .vbars>b').count(),48);
      const data = await page.evaluate(()=>[S.loaded,X.chunks.length,S.history[0]?.content]);
      assert.deepEqual(data,[null,0,'À garder']);
      const v = JSON.parse((await page.textContent('#vectorResult pre')).split('\n\n').at(-1));
      assert(v.length===384 && Math.abs(Math.hypot(...v)-1)<1e-5);
      await mode('texte');
      await only('output');
      assert(await page.isDisabled('#run'));
      console.log('OK · E5-small seul, 384 coordonnées, norme L2, aucun passage indexé');
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
})().catch(err=>{ console.error(err); process.exitCode=1; });
