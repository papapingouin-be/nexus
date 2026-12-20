// Recette 6.3 : lecture des formats de « Mes documents » (CSV, DOCX, ODT, ODS, XLSX, PPTX, texte détecté).
// Lance le code de src/js/48-formats-documents.js dans un contexte isolé, sans navigateur.
// Usage : node tests/recettes/6.3/formats.cjs
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib');
const ROOT = path.resolve(__dirname, '../../..');
const src = fs.readFileSync(path.join(ROOT, 'src/js/48-formats-documents.js'), 'utf8');
const ctx = vm.createContext({TextDecoder, TextEncoder, Blob, Response, DecompressionStream, DataView, Uint8Array, console, Error, Map, String});
const api = vm.runInContext(src + '\n;({zipList, zipRead, officeExtract, csvToText, csvParse, sniffText, xmlDecode})', ctx);

// Écrivain ZIP minimal (entrées stockées ou deflate ; CRC non vérifié par le lecteur).
function makeZip(entries) {
  const locals = [], centrals = []; let off = 0;
  for (const [name, content, deflate] of entries) {
    const raw = Buffer.from(content, 'utf8'), data = deflate ? zlib.deflateRawSync(raw) : raw, nb = Buffer.from(name, 'utf8');
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(deflate ? 8 : 0, 8);
    lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nb.length, 26);
    locals.push(lh, nb, data);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(deflate ? 8 : 0, 10);
    ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nb.length, 28); ch.writeUInt32LE(off, 42);
    centrals.push(ch, nb);
    off += 30 + nb.length + data.length;
  }
  const cd = Buffer.concat(centrals), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return new Uint8Array(Buffer.concat([...locals, cd, end]));
}
const fileOf = (name, u8) => ({name, size: u8.length, arrayBuffer: async () => u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.length), text: async () => Buffer.from(u8).toString('utf8')});

let fails = 0, passes = 0;
const check = (label, cond, extra = '') => { if (cond) passes++; else { fails++; console.log('ÉCHEC :', label, extra); } };
(async () => {
  // 1. CSV : en-tête, guillemets, point-virgule, lignes irrégulières
  const csv = api.csvToText('nom;débit;note\n"Pompe A";12,5;"ligne, avec virgule"\nPompe B;;\n', null);
  check('CSV : délimiteur point-virgule détecté', /délimiteur « ; »/.test(csv.how), csv.how);
  check('CSV : valeur entre guillemets gardée', csv.text.includes('Ligne 1 — nom : Pompe A ; débit : 12,5 ; note : ligne, avec virgule'), csv.text);
  check('CSV : cellule vide omise', csv.text.split('\n')[1] === 'Ligne 2 — nom : Pompe B', csv.text.split('\n')[1]);
  const tsv = api.csvToText('a\tb\n1\t2\n3\t4', '\t');
  check('TSV : deux lignes de données', tsv.how.startsWith('CSV · 2 ligne(s)'), tsv.how);
  check('CSV : guillemets doublés', api.csvParse('x,"a ""b"""', ',')[0][1] === 'a "b"');

  // 2. DOCX
  const docx = makeZip([
    ['[Content_Types].xml', '<Types/>', true],
    ['word/document.xml', '<w:document><w:body><w:p><w:r><w:t>Relais R-17 &amp; contacteur</w:t></w:r></w:p><w:p><w:r><w:t xml:space="preserve">Inspection </w:t></w:r><w:r><w:t>tous les 90 jours</w:t></w:r></w:p><w:p></w:p></w:body></w:document>', true]]);
  const d = await api.officeExtract(fileOf('m.docx', docx), 'docx');
  check('DOCX : paragraphes et entités', d.text === 'Relais R-17 & contacteur\nInspection tous les 90 jours', JSON.stringify(d.text));
  check('DOCX : compression deflate lue', /DOCX · ZIP/.test(d.how), d.how);

  // 3. ODT
  const odt = makeZip([['content.xml', '<office:document-content><office:body><office:text><text:h>Titre</text:h><text:p>Corps <text:s text:c="3"/>espacé</text:p></office:text></office:body></office:document-content>', false]]);
  const o = await api.officeExtract(fileOf('a.odt', odt), 'odt');
  check('ODT : titre et corps', o.text === 'Titre\nCorps    espacé', JSON.stringify(o.text));

  // 4. ODS
  const ods = makeZip([['content.xml', '<office:document-content><office:body><office:spreadsheet><table:table table:name="Essais"><table:table-row><table:table-cell><text:p>Mesure</text:p></table:table-cell><table:table-cell office:value-type="float"><text:p>4,2</text:p></table:table-cell></table:table-row></table:table></office:spreadsheet></office:body></office:document-content>', true]]);
  const s = await api.officeExtract(fileOf('e.ods', ods), 'ods');
  check('ODS : feuille et cellules', s.text === 'Feuille : Essais\nMesure | 4,2', JSON.stringify(s.text));

  // 5. XLSX : chaînes partagées, nombres, cellules en ligne
  const xlsx = makeZip([
    ['xl/sharedStrings.xml', '<sst><si><t>Capteur</t></si><si><t>Température</t></si></sst>', true],
    ['xl/worksheets/sheet1.xml', '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="2"><c r="A2"><v>7</v></c><c r="B2"><v>41.5</v></c></row><row r="3"><c r="A3" t="inlineStr"><is><t>ESP8266</t></is></c></row></sheetData></worksheet>', true]]);
  const x = await api.officeExtract(fileOf('c.xlsx', xlsx), 'xlsx');
  check('XLSX : chaînes partagées et nombres', x.text === 'Feuille : sheet1\nCapteur | Température\n7 | 41.5\nESP8266', JSON.stringify(x.text));

  // 6. PPTX : diapositives dans l'ordre numérique (10 après 2)
  const pptx = makeZip([
    ['ppt/slides/slide10.xml', '<p:sld><a:p><a:r><a:t>Dix</a:t></a:r></a:p></p:sld>', true],
    ['ppt/slides/slide2.xml', '<p:sld><a:p><a:r><a:t>Deux &lt;ok&gt;</a:t></a:r></a:p></p:sld>', true]]);
  const p = await api.officeExtract(fileOf('p.pptx', pptx), 'pptx');
  check('PPTX : ordre des diapositives', p.text === 'Diapositive 2\nDeux <ok>\nDiapositive 10\nDix', JSON.stringify(p.text));

  // 7. Texte détecté et binaire refusé
  check('Texte UTF-8 accepté', api.sniffText(new TextEncoder().encode('Résumé des essais')));
  check('Binaire refusé (octet nul)', !api.sniffText(new Uint8Array([0x50, 0x4b, 0, 3, 0xff])));
  check('Latin-1 refusé (non UTF-8)', !api.sniffText(new Uint8Array([0x63, 0x61, 0x66, 0xe9])));

  // 8. Archive invalide
  let err = null; try { await api.officeExtract(fileOf('x.docx', new Uint8Array([1, 2, 3])), 'docx'); } catch (e) { err = e.message; }
  check('Archive invalide : erreur explicite', err && /ZIP introuvable/.test(err), err);

  console.log(`Recette 6.3 formats : ${passes} réussie(s), ${fails} échec(s).`);
  process.exit(fails ? 1 : 0);
})();
