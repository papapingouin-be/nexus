/* Vérifie le routage des messages du worker spécialisé avec un double local. */
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

(async () => {
  const browser = await chromium.launch({channel: process.env.NEXUS_CHROME || 'chrome', headless: true});
  try {
    const page = await browser.newPage();
    await page.route(/^https?:/, route => route.abort());
    await page.goto(pathToFileURL(path.resolve(process.argv[2] || 'docs/index.html')).href);
    const result = await page.evaluate(async () => {
      const pack = packById('florence');
      for (const n of RUNTIME) rootFiles.set(n, new File(['x'], n));
      for (const [n] of pack.urls) packFiles(pack).set(basename(n), new File(['x'], basename(n)));
      const NativeWorker = window.Worker;
      let worker;
      window.Worker = class {
        constructor() { worker = this; }
        postMessage(data) { this.last = data; }
        terminate() {}
        emit(data) { this.onmessage({data}); }
      };
      try {
        specSetDev('vis', 'cpu');
        specLoadNow('vis');
        worker.emit({type: 'ready'});
        const backend = specLoadedList().find(x => x.key === 'vis').backend;
        const pending = specRun('vis', {blob: new Blob(['image'])});
        worker.emit({type: 'log', text: 'génération lancée'});
        worker.emit({type: 'progress', file: 'test'});
        worker.emit({type: 'result', text: 'description', ms: 12});
        const output = await pending;
        return {backend, text: output.text, phase: SPEC.vis.phase};
      } finally { specUnload('vis'); window.Worker = NativeWorker; }
    });
    assert.deepEqual(result, {backend: 'WASM · CPU', text: 'description', phase: 'ready'});
    console.log('OK · état CPU et messages intermédiaires du worker');
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
