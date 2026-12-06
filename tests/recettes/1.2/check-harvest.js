// Vérification hors navigateur : chaque texte relevé à l'écran pendant les recettes (en français) passe dans le traducteur.
// Sortie : textes d'interface restés en français (hors zones de données).
const fs = require('fs'); const core = require('./src/i18n-core.js');
const [, , H, LANGDIR, OUT] = process.argv;
const fr = JSON.parse(fs.readFileSync(LANGDIR + '/fr.json')).strings, en = JSON.parse(fs.readFileSync(LANGDIR + '/en-GB.json')).strings;
const T = core(fr, en, {polish: require('./src/i18n-polish.js')['en-GB']});
const DATA = [/#output$/, /#output>span\.prev/, /#tokStrip/, /#eTokStrip/, /span\.pc$/, /#decBody>span\.fr/, /div\.psg$/, /div\.psg>u/, /#exInput/, /textarea/, /#bigPiece/, /#inStrip/, /#ctxStrip/, /#eTokBig/, /#tokTryOut/, /pre$/, /code$/, /#langSel/, /#cOut/, /div\.toks/, /#exPred/, /#tLog>table\.xt>tbody>tr>td@title/, /#modalBody>div>button@title/, /#eSim>table\.simt>tbody>tr>td\.tx/, /#cFlyLayer/];
const FR = /[àâçéèêëîïôûùüÿœÀÉÈ]|(?<![\p{L}])(le|la|les|des|du|de|un|une|et|est|pas|en|pour|sur|avec|pour|dans|aucun|aucune|au|aux|ou|par|ce|cette|sans|selon|puis|plus|non|vers|chaque|depuis|entre|formule|fichier|fichiers|couches|mémoire|pos|car|Fin|fin|graine|tirage|appel|appels|étapes|réussis|vue|Vue|Charger|lecture|données|Données)(?![\p{L}])/u;
const L = fs.readFileSync(H, 'utf8').trim().split('\n').map(JSON.parse);
const miss = new Map(); let n = 0;
for (const o of L) {
  if (DATA.some(r => r.test(o.z))) continue;
  const t = o.t; if (/^\s*[{[]/.test(t)) { try { JSON.parse(t); continue; } catch {} }
  if (/^\s*</.test(t)) continue;
  n++;
  const r = T.tr(t); const out = r ?? t;
  // reste-t-il du français ? on retire les segments cités « … »
  const rest = out.replace(/«[^»]*»/g, '').replace(/\{".*$/, '').replace(/\bnon-|et al\./g, '');
  if (FR.test(rest)) { const k = out; if (!miss.has(k)) miss.set(k, { src: t, z: o.z, a: o.a, c: 0 }); miss.get(k).c++; }
}
const grp = new Map(); for (const [k, v] of miss) { const g = k.replace(/\d[\d\s,.]*/g, '#'); if (!grp.has(g)) grp.set(g, {...v, c: 0, k}); grp.get(g).c += v.c; }
const arr = [...grp.entries()].map(([g, v]) => [v.k, v]).sort((a, b) => b[1].c - a[1].c);
fs.writeFileSync(OUT, arr.map(([k, v]) => v.c + '\t' + v.z + (v.a ? '@' + v.a : '') + '\t' + JSON.stringify(v.src) + '\t→ ' + JSON.stringify(k)).join('\n'));
console.log('textes examinés', n, '· restés en français', arr.length);
