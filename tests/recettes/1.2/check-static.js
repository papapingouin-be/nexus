// Vérification statique : chaque texte français du code de NEXUS (balisage + littéraux JS) doit être traduit par les fichiers
// de langue, ou figurer dans la liste des exclusions motivées. Usage : check-static.js nexus.html dossier-langues exclusions.json
const fs = require('fs'), cp = require('child_process'), path = require('path');
const [, , HTML, LANGDIR, EXCL] = process.argv;
const core = require('./src/i18n-core.js'), P = require('./src/i18n-polish.js')['en-GB'];
const fr = JSON.parse(fs.readFileSync(LANGDIR + '/fr.json')), en = JSON.parse(fs.readFileSync(LANGDIR + '/en-GB.json'));
const ex = JSON.parse(fs.readFileSync(EXCL));
// 1. clés
const kf = Object.keys(fr.strings), ke = Object.keys(en.strings);
const missEn = kf.filter(k => !(k in en.strings) || !String(en.strings[k]).trim()), extraEn = ke.filter(k => !(k in fr.strings));
const ph = kf.filter(k => fr.strings[k].includes('{}') && !en.strings[k].includes('{}'));
const same = kf.filter(k => fr.strings[k] === en.strings[k]);
console.log(`clés : fr ${kf.length}, en-GB ${ke.length} · manquantes en en-GB : ${missEn.length} · en trop : ${extraEn.length} · repère {} perdu : ${ph.length} · identiques fr = en : ${same.length}`);
// 2. textes du code
const tmp = path.join(require('os').tmpdir(), 'frags-' + process.pid + '.json');
cp.execFileSync('node', [path.join(__dirname, 'extract.js'), HTML, tmp]);
const html = fs.readFileSync(HTML, 'utf8'); const langLine = html.slice(html.indexOf('<script>') + 8, html.indexOf('const NEXUS_LANGS')).split('\n').length;
const frags = JSON.parse(fs.readFileSync(tmp));
const T = core(fr.strings, en.strings, {polish: P});
const FR = /[àâçéèêëîïôûùüÿœÀÉÈ]|(?<![\p{L}])(le|la|les|des|du|de|un|une|et|est|pas|sur|avec|pour|dans|aucun|aucune|au|aux|ou|par|ce|cette|sans|selon|puis|plus|non|vers|chaque|depuis|entre|en)(?![\p{L}])/u;
const pats = Object.keys(ex.patterns).filter(p => !p.startsWith('^js:')).map(p => new RegExp(p));
const seen = new Set(), left = [], excluded = [];
for (const o of frags) {
  if (o.src === 'js:' + langLine) continue;   // contenu des fichiers de langue
  const c = o.t.replace(/^">|^>(?! )/, '').replace(/\s+/g, ' ').trim(); if (seen.has(c)) continue; seen.add(c);
  if (!FR.test(c)) continue;
  if (c in ex.texts || pats.some(r => r.test(c))) { excluded.push(c); continue; }
  const out = T.tr(c) ?? c; const rest = out.replace(/«[^»]*»|“[^”]*”/g, '').replace(/\bnon-|et al\./g, '');
  if (FR.test(rest)) left.push(o.src + '\t' + JSON.stringify(c) + '\t→ ' + JSON.stringify(out));
}
console.log(`textes du code : ${seen.size} uniques · français exclus avec motif : ${excluded.length} · restés en français : ${left.length}`);
left.forEach(l => console.log('  ' + l));
process.exitCode = missEn.length || extraEn.length || ph.length || left.length ? 1 : 0;
