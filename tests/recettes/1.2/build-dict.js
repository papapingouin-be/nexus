// Construit les fichiers de langue fr.json et en-GB.json à partir de la liste extraite (list.json) et des traductions (tr/*.tsv).
const fs = require('fs'), path = require('path');
const list = require('./list.json');
const OUT = process.argv[2] || 'lang';
fs.mkdirSync(OUT, { recursive: true });
const clean = t => t.replace(/^">|^>(?! )/, '').replace(/\s+/g, ' ').trim();
const pairs = new Map();
for (const f of fs.readdirSync('tr').filter(f => f.endsWith('.tsv')).sort()) {
  for (const line of fs.readFileSync(path.join('tr', f), 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const c = line.split('\t');
    let fr, en;
    if (c[0] === '+') { fr = c[1]; en = c[2]; } else { const i = +c[0]; if (!(i >= 0 && i < list.length)) throw Error(f + ': index ' + c[0]); fr = list[i]; en = c[1]; }
    fr = clean(fr); en = (en ?? '').trim();
    if (!fr || !en) throw Error(f + ': ligne vide ' + line);
    if (fr === en) continue;
    if (pairs.has(fr) && pairs.get(fr) !== en) console.warn('double traduction pour «', fr, '» :', pairs.get(fr), '|', en);
    pairs.set(fr, en);
  }
}
const fold = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/œ/g, 'oe').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const keys = new Map(), used = new Set();
for (const fr of [...pairs.keys()]) {
  let base = fold(fr).split('_').filter(Boolean).slice(0, 6).join('_') || 'sym'; base = 'ui.' + base; let k = base, n = 2;
  while (used.has(k)) k = base + '_' + n++;
  used.add(k); keys.set(fr, k);
}
const meta = (lang, name) => ({ format: 'nexus-lang', version: 1, nexus: '1.2', lang, name, reference: 'fr', strings: {} });
const fr = meta('fr', 'Français'), en = meta('en-GB', 'English (UK)');
const sorted = [...pairs.keys()].sort((a, b) => keys.get(a) < keys.get(b) ? -1 : 1);
for (const t of sorted) { fr.strings[keys.get(t)] = t; en.strings[keys.get(t)] = pairs.get(t); }
fs.writeFileSync(path.join(OUT, 'fr.json'), JSON.stringify(fr, null, 1) + '\n');
fs.writeFileSync(path.join(OUT, 'en-GB.json'), JSON.stringify(en, null, 1) + '\n');
console.log('clés :', pairs.size);
