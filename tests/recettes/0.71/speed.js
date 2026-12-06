const { chromium } = require('playwright'); const path=require('path');
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome'});const p=await b.newPage();
await p.goto('file://'+process.argv[2]);const D=process.argv[3];
await p.setInputFiles('#fileInput',['transformers.min.js','ort-wasm-simd-threaded.jsep.mjs','ort-wasm-simd-threaded.jsep.wasm'].map(f=>path.join(__dirname,'modelsdir',f)).concat(['config.json','tokenizer.json','tokenizer_config.json','generation_config.json','onnx/model_q4.onnx'].map(f=>path.join(D,f))));
await p.click('#btnLoad');await p.waitForFunction(()=>/PRÊT/.test(document.getElementById('phase').textContent),null,{timeout:120000});
await p.evaluate(()=>{Object.assign(gen,{sample:false,max:100});});await p.evaluate(()=>startRun());
await p.waitForFunction(()=>/TERMINÉ/.test(document.getElementById('phase').textContent),null,{timeout:120000});
console.log(await p.evaluate(()=>JSON.stringify(runSummary(R).fwd)));await b.close();})();
