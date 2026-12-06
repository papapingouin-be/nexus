#!/usr/bin/env node
'use strict';

// Rejoue l'exemple sur le pack de test local, sans appel réseau externe.
// Usage : node tests/scenarios/replay-scenario.js dist/nexus-v4.2-scenarios.html <dossier-pack-test> [scenario.json] [dossier-preuves] [dossier-runtime]
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
let chromium;
try { ({chromium} = require('/opt/node-tools/node_modules/playwright')); }
catch { ({chromium} = require('playwright')); }

const [htmlArg, packArg, scenarioArg = 'docs/scenarios/prise-en-main.json', outArg = 'docs/scenarios/preuves', runtimeArg = '/root/enc/rt'] = process.argv.slice(2);
if (!htmlArg || !packArg) {
  console.error('Usage: node tests/scenarios/replay-scenario.js <html> <dossier-pack-test> [scenario.json] [dossier-preuves] [dossier-runtime]');
  process.exit(2);
}
const htmlPath = path.resolve(htmlArg), packPath = path.resolve(packArg), scenarioPath = path.resolve(scenarioArg), outPath = path.resolve(outArg), runtimePath = path.resolve(runtimeArg);
const versionPath = path.join(path.dirname(htmlPath), '..', 'VERSION');
for (const p of [htmlPath, scenarioPath]) if (!fs.existsSync(p)) throw new Error('Fichier absent : ' + p);
if (!fs.statSync(packPath).isDirectory()) throw new Error('Dossier du pack de test absent : ' + packPath);
if (!fs.statSync(runtimePath).isDirectory()) throw new Error('Dossier du runtime absent : ' + runtimePath);

function filesUnder(dir) {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap(entry => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? filesUnder(full) : [full];
  });
}
const packPaths = filesUnder(packPath);
const names = new Set(packPaths.map(p => path.basename(p)));
const required = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'generation_config.json', 'model_q4.onnx'];
const missing = required.filter(name => !names.has(name));
if (missing.length) throw new Error('Pack de test incomplet : ' + missing.join(', '));
const runtimePaths = filesUnder(runtimePath);
const runtimeNames = new Set(runtimePaths.map(p => path.basename(p)));
const requiredRuntime = ['transformers.min.js', 'ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm'];
const missingRuntime = requiredRuntime.filter(name => !runtimeNames.has(name));
if (missingRuntime.length) throw new Error('Runtime local incomplet : ' + missingRuntime.join(', '));
const uploadPaths = [...packPaths, ...runtimePaths];
const expectedVersion = fs.readFileSync(versionPath, 'utf8').trim();

fs.mkdirSync(outPath, {recursive: true});
const html = fs.readFileSync(htmlPath);
const server = http.createServer((req, res) => {
  if (req.url === '/' || req.url === '/app.html') {
    res.writeHead(200, {'content-type': 'text/html; charset=utf-8'});
    res.end(html);
  } else {
    res.writeHead(404); res.end('not found');
  }
});

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const {port} = server.address();
  const context = await chromium.launchPersistentContext(path.join(os.tmpdir(), 'nexus-scenarios-profile-' + process.pid), {
    executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'],
    viewport: {width: 1366, height: 900}, acceptDownloads: true,
  });
  const externalRequests = [];
  await context.addInitScript(() => localStorage.setItem('nexus.wizard.off', '1'));
  await context.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return route.continue();
    externalRequests.push(u.href);
    return route.abort('blockedbyclient');
  });
  const page = context.pages()[0] || await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:' + port + '/app.html');
  await page.waitForSelector('#nexusScenarioOpen');
  await page.locator('#nexusScenarioOpen').click();
  await page.locator('#nexusScenarioFile').setInputFiles(scenarioPath);
  await page.waitForFunction(() => !document.getElementById('nexusScenarioRun').disabled);

  const popupPromise = page.waitForEvent('popup');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#nexusScenarioRun').click();
  const popup = await popupPromise;
  popup.on('pageerror', e => errors.push(e.message));
  await popup.waitForURL(u => u.hostname === '127.0.0.1' && u.pathname === '/app.html');
  await popup.waitForSelector('#fileInput');
  await popup.locator('#fileInput').setInputFiles(uploadPaths.map(file => ({
    name: path.basename(file), mimeType: 'application/octet-stream', buffer: fs.readFileSync(file),
  })));
  await popup.waitForFunction(() => !document.getElementById('btnLoad').disabled, null, {timeout: 60000});

  const download = await downloadPromise;
  const proofPath = path.join(outPath, download.suggestedFilename());
  await download.saveAs(proofPath);
  const proof = JSON.parse(fs.readFileSync(proofPath, 'utf8'));
  // Empreinte du fichier HTML testé, calculée ici (la page ne peut pas hacher son propre fichier).
  proof.htmlFileSha256 = require('node:crypto').createHash('sha256').update(fs.readFileSync(path.resolve(htmlArg))).digest('hex');
  fs.writeFileSync(proofPath, JSON.stringify(proof, null, 2) + '\n');
  const failed = proof.status !== 'fait' || proof.steps.some(s => s.status !== 'fait') || !/^[a-f0-9]{64}$/.test(proof.htmlFileSha256 || '') || proof.nexusVersion?.value !== expectedVersion || proof.nexusVersion?.source !== 'VERSION';
  if (failed) throw new Error('Preuve du scénario non conforme : ' + JSON.stringify({status: proof.status, steps: proof.steps.map(s => s.status), version: proof.nexusVersion, sha256: proof.htmlSha256}));
  if (errors.length) throw new Error('Erreurs JavaScript : ' + errors.join(' | '));
  if (externalRequests.length) throw new Error('Accès réseau externe bloqué : ' + externalRequests.join(', '));
  console.log('PASS scénario réel · ' + proof.steps.length + ' étapes · NEXUS ' + proof.nexusVersion.value + ' · preuve ' + proofPath);
  await context.close();
  await new Promise(resolve => server.close(resolve));
})().catch(async error => {
  console.error('FAIL scénario : ' + error.stack);
  try { await server.close(); } catch {}
  process.exitCode = 1;
});
