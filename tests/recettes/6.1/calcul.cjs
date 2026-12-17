/* node tests/recettes/6.1/calcul.cjs DOSSIER_DES_MODELES [wasm|webgpu] [HTML]
   Chrome, Playwright et pack SmolLM2 Q4 local. WebGPU exige un adaptateur disponible. */
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

(async () => {
  const [, , root, target = 'wasm', file = 'docs/index.html'] = process.argv;
  assert(root && ['wasm','webgpu'].includes(target));
  const browser = await chromium.launch({channel:process.env.NEXUS_CHROME || 'chrome', headless:true});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:900}});
    const errors = [];
    page.setDefaultTimeout(10000);
    page.on('pageerror', e => { errors.push(e.message); console.error(e.stack); });
    await page.route(/^https?:/, r => { errors.push(r.request().url()); return r.abort(); });
    const text = sel => page.locator(sel).innerText();
    const click = sel => page.locator(sel).click();
    const state = expected => page.locator('.mm-type[data-state="'+expected+'"]:has([value="txt"])').waitFor();
    await page.goto(pathToFileURL(path.resolve(file)).href);
    await click('#wzX');
    await state('');
    await page.setInputFiles('#fileInput', [
      'transformers.min.js','ort-wasm-simd-threaded.jsep.mjs','ort-wasm-simd-threaded.jsep.wasm',
      'config.json','tokenizer.json','tokenizer_config.json','generation_config.json','model_q4.onnx'
    ].map(n => path.resolve(root,n)));
    await state('selected');
    await click('.mm-model:has([value=""])');
    await state('');
    await click('.mm-model:has([value="smol"])');
    await state('selected');
    await click('.mm-device:has([value="'+target+'"])');
    await page.evaluate(()=>switchView('infer'));
    await click('#jumpCompute');
    assert(await page.locator('#laneCpu').isVisible());
    assert.equal(await page.locator('#laneGpu').isVisible(),target==='webgpu');
    assert.equal(await text('#selMeasure'),'N.D.');
    if (target==='webgpu') assert.match(await text('#gpuCache'),/non observé/);
    await page.evaluate(()=>loadModelNow());
    await page.waitForFunction(()=>['ready','error'].includes(S.phase),undefined,{timeout:210000});
    const device = await page.evaluate(()=>S.device);
    assert.equal(device?.used,target,JSON.stringify(device));
    await page.evaluate(()=>switchView('models'));
    await state('loaded');
    await click('.mm-type:has([value="vis"])');
    await state('loaded');
    assert.equal(await page.locator('.mm-type:has([value="txt"]) input').isChecked(),false);
    // Exécution reprend la transformation sélectionnée dans Modèles et moteurs.
    await click('.mm-type:has([value="txt"])');
    await page.evaluate(()=>{switchView('infer'); gen.anim=true;});
    await click('#jumpCompute');
    if(target==='wasm') assert.match(await text('#coreRow'),new RegExp(device.threads.used+' thread'));
    await page.evaluate(()=>startRun({text:'Donne un mot.',gen:{...gen,max:4,sample:false}}));
    await page.waitForFunction(()=>R?.end && !Anim.busy,undefined,{timeout:180000});
    const data = await page.evaluate(()=>({kv:R.kv, size:memParts().kv, flow:Anim.flyLog.filter(x=>x[1]==='att'), end:R.end}));
    assert(data.kv?.bytes>0 && data.flow.length,JSON.stringify(data));
    const gpuCache = data.kv.loc==='gpu';
    assert.equal(data.size,gpuCache ? 0 : data.kv.bytes);
    assert(data.flow.every(x=>x[2]===(gpuCache?'gpuCache':'cellKV')));
    assert.equal(await text('#selMeasure'),'OBS');
    await click('#cellKV');
    assert.match(await text('#modalBody'),gpuCache ? /GPU · taille déduite/ : /CPU · octets lus/);
    await click('#modalClose');
    for (const width of [1440,1024,390]) {
      await page.setViewportSize({width,height:900});
      await click('#jumpCompute');
      const info = await page.evaluate(()=>{
        const cpu = $('laneCpu').getBoundingClientRect();
        return [cpu.width>0 && cpu.top>=0 && cpu.bottom<=innerHeight,
          ...['viewInfer','cpuBox','sched','mm'].map(id=>$(id).scrollWidth-$(id).clientWidth)];
      });
      assert(info[0] && info.slice(1).every(d=>d<=2),width+' px '+JSON.stringify(info));
    }
    await page.setViewportSize({width:1440,height:900});
    await page.evaluate(()=>{gen.anim=false;gen.history=true;});
    await click('[data-outmode=image]');
    await click('[data-outsub=vectorielle]');
    assert(await page.locator('#svgGuide').isChecked());
    await page.fill('#prompt','Dessine un carré rouge au centre.');
    await click('#run');
    await page.waitForFunction(()=>R?.svg && !!R.end,undefined,{timeout:300000});
    const result = await page.evaluate(()=>{
      const svg = $('svgOut').querySelector('pre')?.textContent || '';
      const rect = new DOMParser().parseFromString(svg,'image/svg+xml').querySelector('rect');
      return {svg, saved:S.history.at(-1)?.content, diagnostic:$('svgInfo').textContent,
        rect:['x','y','width','height','fill'].map(a=>rect?.getAttribute(a))};
    });
    assert(result.svg.startsWith('<svg ') && result.svg.endsWith('</svg>'),result.diagnostic);
    assert.equal(result.svg,result.saved);
    const [x,y,w,h,fill] = result.rect;
    assert.equal(fill,'red'); assert.equal(w,h); assert.equal(x,y); assert.equal(2*x+Number(w),256);
    await click('[data-outmode=texte]');
    assert(await page.locator('#output').isVisible());
    assert(!await page.locator('#svgPanel').isVisible());
    console.log('OK · SVG guidé, carré rouge centré, code et historique identiques');
    await page.evaluate(()=>unloadModel());
    assert.equal(await text('#selMeasure'),'N.D.');
    assert.equal(await text('#vKV'),'—');
    assert.deepEqual(errors,[]);
    console.log('OK ·',target,device.threads,'· cache',data.kv.loc,data.kv.bytes,'octets · flux et 3 largeurs');
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
