// DISK-03 : téléchargement simulé par interception réseau (réponses CDN gzip, Content-Length compressé), dossier = OPFS.
const { chromium } = require('playwright'); const fs=require('fs'), zlib=require('zlib'), http=require('http'), path=require('path');
const DIR=__dirname, HTML=process.argv[2];
let mode='ok';
const srv=http.createServer((q,r)=>{ if(q.url.startsWith('/cdn/')){ const n=q.url.split('/').pop(); let body=fs.readFileSync(path.join(DIR,'modelsdir',n)); const gz=zlib.gzipSync(body);
  if(mode==='trunc'&&n==='transformers.min.js'){ r.writeHead(200,{'content-encoding':'gzip','content-length':String(gz.length)}); r.write(gz.subarray(0,gz.length>>1)); setTimeout(()=>r.destroy(),50); return; }
  r.writeHead(200,{'content-encoding':'gzip','content-length':String(gz.length),'content-type':'application/octet-stream'}); r.end(gz); return; }
 r.setHeader('content-type','text/html');r.end(fs.readFileSync(HTML))}).listen(8765);
(async()=>{const b=await chromium.launch();const ctx=await b.newContext();const page=await ctx.newPage();const errs=[];page.on('pageerror',e=>errs.push(e.message));
await page.route('https://cdn.jsdelivr.net/**', async route=>{ const n=route.request().url().split('/').pop(); let body=fs.readFileSync(path.join(DIR,'modelsdir',n));
  if(mode==='trunc'&&n==='transformers.min.js') body=body.subarray(0,500000);
  const gz=zlib.gzipSync(body); await route.fulfill({status:200,headers:{'content-encoding':'gzip','content-length':String(gz.length),'access-control-allow-origin':'*'},body:gz}); });
await page.goto('http://127.0.0.1:8765/');
await page.evaluate(()=>{packById('runtime').urls=RUNTIME.map(n=>[n,'http://127.0.0.1:8765/cdn/'+n]);window.showDirectoryPicker=async()=>{const r=await navigator.storage.getDirectory(); for await (const k of r.keys()) await r.removeEntry(k); return r;}});
await page.click('#modes button[data-mode=acquire]'); await page.click('[data-pk=runtime]'); await page.click('#acqDest'); await page.waitForTimeout(300);
for (const m of ['trunc','ok']) { mode=m; await page.click('#dlGo'); await page.waitForFunction(()=>!dl.busy && dl.msg,null,{timeout:60000});
  const st=await page.evaluate(()=>({msg:dl.msg,rows:[...document.querySelectorAll('.frow span')].map(e=>e.textContent),ready:runtimeReady(),sizes:[...rootFiles.values()].map(f=>f.name+':'+f.size)}));
  console.log(m, JSON.stringify(st)); if(m==='ok') await page.screenshot({path:path.join(DIR,'shots','15-telechargement-gzip.png')}); }
console.log('logs', (await page.evaluate(()=>logLines.slice(0,6))).join('\n'));
console.log('erreurs', errs.length); await b.close(); srv.close();})();
