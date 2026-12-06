// Fichiers de langue 1.3 = fichiers 1.2 + textes ajoutés par la 1.3 (mêmes règles de clé que build-dict.js).
// Usage : node add-keys-1.3.js DOSSIER_1.2 DOSSIER_1.3 ajouts-1.3.tsv
const fs = require('fs'), path = require('path');
const [, , IN, OUT, TSV] = process.argv;
const fr = JSON.parse(fs.readFileSync(path.join(IN, 'fr.json'))), en = JSON.parse(fs.readFileSync(path.join(IN, 'en-GB.json')));
const fold = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/œ/g, 'oe').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const known = new Map(Object.entries(fr.strings).map(([k, v]) => [v, k])), added = [];
for (const line of fs.readFileSync(TSV, 'utf8').split('\n')) {
  if (!line.trim() || line.startsWith('#')) continue;
  const [f, e] = line.split('\t').map(x => x.trim()); if (!f || !e) throw Error('ligne incomplète : ' + line);
  if (known.has(f)) { if (en.strings[known.get(f)] !== e) throw Error('déjà traduit autrement : ' + f); continue; }
  const base = 'ui.' + (fold(f).split('_').filter(Boolean).slice(0, 6).join('_') || 'sym'); let k = base, n = 2;
  while (k in fr.strings) k = base + '_' + n++;
  fr.strings[k] = f; en.strings[k] = e; known.set(f, k); added.push(k);
}
const sortS = o => Object.fromEntries(Object.entries(o).sort((a, b) => a[0] < b[0] ? -1 : 1));
for (const p of [fr, en]) { p.nexus = '1.3'; p.strings = sortS(p.strings); }
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'fr.json'), JSON.stringify(fr, null, 1) + '\n');
fs.writeFileSync(path.join(OUT, 'en-GB.json'), JSON.stringify(en, null, 1) + '\n');
fs.writeFileSync(path.join(OUT, 'ajouts-1.3.json'), JSON.stringify(added, null, 1) + '\n');
console.log('clés :', Object.keys(fr.strings).length, '· ajoutées :', added.length, added.join(', '));
