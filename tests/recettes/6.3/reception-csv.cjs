// Recette 6.3 (prototype ESP8266) : réception d'un CSV collé ou choisi : validation des colonnes et aperçu.
// Charge src/js/48 et src/js/49 dans un contexte isolé, sans DOM. Usage : node tests/recettes/6.3/reception-csv.cjs
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '../../..');
const src = ['48-formats-documents.js', '49-entrainement.js'].map(f => fs.readFileSync(path.join(ROOT, 'src/js', f), 'utf8')).join('\n');
const ctx = vm.createContext({TextDecoder, TextEncoder, Blob, Response, DecompressionStream, DataView, Uint8Array, console, Error, Map, Set, Float64Array, Math, Number, Date, setTimeout, performance});
const api = vm.runInContext(src + '\n;({rxReceive, trSynth, trParseDataset, csvParse, csvDelim})', ctx);

let fails = 0, passes = 0;
const check = (label, cond, extra = '') => { if (cond) passes++; else { fails++; console.log('ÉCHEC :', label, extra); } };

const HEAD = 'pr_gauche,pr_droite,commande,erreur_bord,etiquette';
const rowsOf = (n, f) => Array.from({length: n}, (_, i) => f(i)).join('\n');
const good = HEAD + '\n' + rowsOf(30, i => [500 + i, 480 - i, 40, (i * 0.01).toFixed(2), i % 2 ? 'ok' : 'bord'].join(','));

// 1. Cas valide : virgule, 30 lignes, étiquette reconnue par son nom
let r = api.rxReceive(good);
check('Valide : ok', r.ok, JSON.stringify(r.errors));
check('Valide : 30 lignes, 5 colonnes', r.n === 30 && r.head.length === 5, r.n + ' ' + r.head.length);
check('Valide : étiquette = etiquette', r.label === 4 && r.head[r.label] === 'etiquette', String(r.label));
check('Valide : colonnes numériques reconnues', r.cols.slice(0, 4).every(c => c.kind === 'nombre'), JSON.stringify(r.cols));

// 2. Point-virgule et BOM, séparateur décimal à la française
const fr = '\uFEFF' + HEAD.replace(/,/g, ';') + '\n' + rowsOf(25, i => [500 + i, 480, 40, (i * 0.5).toString().replace('.', ','), 'ok'].join(';'));
r = api.rxReceive(fr);
check('Point-virgule : délimiteur détecté', r.delim === ';' && r.head.length === 5, r.delim);
check('Point-virgule : décimale virgule acceptée', r.cols[3].kind === 'nombre' && r.ok, JSON.stringify(r.cols[3]));

// 3. Refus : trop peu de lignes, en-tête seul, texte vide
check('Refus : texte vide', !api.rxReceive('   ').ok && /aucun texte/.test(api.rxReceive('   ').errors[0]));
check('Refus : en-tête seul', !api.rxReceive(HEAD).ok);
const few = api.rxReceive(HEAD + '\n' + rowsOf(5, i => [1, 2, 3, 4, 'ok'].join(',')));
check('Refus : 5 lignes', !few.ok && /moins de 20/.test(few.errors.join()), few.errors.join());

// 4. Refus : colonnes en double
const dup = api.rxReceive('a,a,b\n' + rowsOf(25, i => [1, 2, 'ok'].join(',')));
check('Refus : en-tête en double', !dup.ok && /en double/.test(dup.errors.join()), dup.errors.join());

// 5. Avertissements : ligne trop courte, valeur vide, colonne texte exclue (sans refuser)
const warn = HEAD + '\n' + rowsOf(24, i => (i === 3 ? '500,480,40' : [500, 480, '', 0.1, 'ok'].join(','))) + '\nx,y,z,w,v';
r = api.rxReceive(warn);
check('Avertissements : pas de refus pour des cas gérables', r.ok, JSON.stringify(r.errors));
check('Avertissements : ligne incomplète signalée', r.warnings.some(w => /n'ont pas 5 valeurs/.test(w)), JSON.stringify(r.warnings));
check('Avertissements : valeurs vides signalées', r.warnings.some(w => /vide/.test(w)));
const txt = api.rxReceive('nom,a,etiquette\n' + rowsOf(25, i => ['pièce' + i, i, i % 2 ? 'ok' : 'bord'].join(',')));
check('Avertissements : colonne texte exclue des entrées', txt.ok && txt.warnings.some(w => /non numériques.*nom/.test(w)), JSON.stringify(txt.warnings));

// 6. Étiquette par défaut : dernière colonne si aucun nom reconnu
const plain = 'a,b,c\n' + rowsOf(25, i => [i, i * 2, i % 3].join(','));
r = api.rxReceive(plain);
check('Étiquette par défaut : dernière colonne', r.ok && r.label === 2, String(r.label));

// 7. Le texte d'origine est conservé pour le chargement dans l'entraînement
check('Texte brut conservé', api.rxReceive(good).raw === good);

// 8. Jeu synthétique ESP8266 : doit être accepté tel quel
r = api.rxReceive(api.trSynth(600, 7));
check('Synthétique : accepté, 600 lignes, étiquette etat', r.ok && r.n === 600 && r.head[r.label] === 'etat', JSON.stringify(r.errors));

console.log(`${passes} réussite(s), ${fails} échec(s)`);
process.exit(fails ? 1 : 0);
