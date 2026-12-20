// Recette 6.3 navigateur (Chromium via Playwright, hors ligne) : chargement, « Mes documents », ingestion CSV et DOCX,
// entraînement synthétique. Usage : node tests/recettes/6.3/navigateur.cjs /chemin/vers/nexus-v6.3-scenarios.html
const {chromium} = require('playwright'), path = require('path'), fs = require('fs'), zlib = require('zlib');
const HTML = path.resolve(process.argv[2] || 'dist/nexus-v6.3-scenarios.html');
const OUT = process.env.NX_OUT || '/tmp/nx63';
fs.mkdirSync(OUT, {recursive: true});

// Un DOCX minimal (ZIP déflaté) écrit sur le disque pour le sélecteur de fichiers
function zipOne(name, text) {
  const raw = Buffer.from(text, 'utf8'), data = zlib.deflateRawSync(raw), nb = Buffer.from(name), lh = Buffer.alloc(30), ch = Buffer.alloc(46), end = Buffer.alloc(22);
  lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nb.length, 26);
  ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nb.length, 28);
  const cdSize = 46 + nb.length, off = 30 + nb.length + data.length;
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(cdSize, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([lh, nb, data, ch, nb, end]);
}
const docxPath = path.join(OUT, 'procedure-r17.docx'), csvPath = path.join(OUT, 'essais.csv');
fs.writeFileSync(docxPath, zipOne('word/document.xml', '<w:document><w:body><w:p><w:r><w:t>Le relais R-17 se contrôle tous les 90 jours.</w:t></w:r></w:p></w:body></w:document>'));
fs.writeFileSync(csvPath, 'pompe;debit;temp\nA;12,5;41\nB;9,0;44\nC;11,2;\n');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({viewport: {width: 1366, height: 900}, deviceScaleFactor: 1});
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  let pass = 0, fail = 0;
  const ok = (l, c, x = '') => { if (c) pass++; else { fail++; console.log('ÉCHEC :', l, x); } };
  await page.goto('file://' + HTML, {waitUntil: 'load'});
  await page.waitForTimeout(800);
  await page.evaluate(() => { if (typeof wzClose === 'function' && document.getElementById('wizard')?.open) wzClose(); });
  await page.waitForTimeout(200);
  // Libellé « Mes documents » dans la barre des vues
  ok('Bouton « Mes documents » présent', await page.locator('#modes button[data-mode="docs"]').innerText().then(t => t.trim() === 'Mes documents'));
  ok('Bouton « Entraînement » présent', await page.locator('#modes button[data-mode="train"]').count() === 1);

  // Documents : DOCX et CSV via le sélecteur de fichiers
  await page.evaluate(() => switchView('docs'));
  await page.waitForTimeout(300);
  await page.locator('#dFileInput').setInputFiles([docxPath, csvPath]);
  await page.waitForFunction(() => document.querySelectorAll('.drow .dst.ready, .drow .dst.err').length >= 2, null, {timeout: 15000}).catch(() => {});
  const rows = await page.locator('#dList .drow').allInnerTexts();
  ok('DOCX lu (texte prêt)', rows.some(t => /procedure-r17\.docx/.test(t) && /texte prêt/.test(t)), JSON.stringify(rows));
  ok('CSV lu (texte prêt)', rows.some(t => /essais\.csv/.test(t) && /texte prêt/.test(t)), JSON.stringify(rows));
  await page.locator('#dList .drow', {hasText: 'essais.csv'}).click({position: {x: 40, y: 20}});
  await page.waitForTimeout(200);
  const prev = await page.locator('#dPrev').innerText();
  ok('CSV : « colonne : valeur » par ligne', /Ligne 1 — pompe : A ; debit : 12,5 ; temp : 41/.test(prev), prev.slice(0, 200));
  ok('CSV : cellule vide omise', /Ligne 3 — pompe : C ; debit : 11,2(?! ; temp)/.test(prev), prev.slice(0, 300));
  await page.screenshot({path: path.join(OUT, 'documents-6.3.png')});

  // Entraînement : jeu synthétique, 12 époques
  await page.evaluate(() => switchView('train'));
  await page.waitForTimeout(300);
  await page.locator('#trSynth').click();
  await page.waitForTimeout(300);
  ok('Données synthétiques chargées', /600 lignes utilisables/.test(await page.locator('#trDataNote').innerText()));
  await page.locator('#trEp').fill('12');
  await page.locator('#trGo').click();
  await page.waitForFunction(() => /classification/.test(document.querySelector('#trFinal')?.innerText || ''), null, {timeout: 60000}).catch(() => {});
  const fin = await page.locator('#trFinal').innerText();
  ok('Entraînement terminé avec précision affichée', /Précision sur validation/.test(fin), fin.slice(0, 200));
  ok('Courbe de perte tracée', await page.locator('#trCurve polyline').count() === 2);
  await page.locator('#trPredBtn').click();
  ok('Prédiction affichée', /·|valeur prédite/.test(await page.locator('#trPredRes').innerText()));
  await page.screenshot({path: path.join(OUT, 'entrainement-6.3.png'), fullPage: false});

  ok('Aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
  console.log(`Recette 6.3 navigateur : ${pass} réussie(s), ${fail} échec(s). Captures dans ${OUT}.`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
