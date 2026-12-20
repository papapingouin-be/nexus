// Recette 6.6 (voiture 3D) : intégration de la trajectoire schématique à partir du CSV.
// Charge src/js/48 et src/js/52 dans un contexte isolé, sans DOM. Usage : node tests/recettes/6.6/voiture-3d.cjs
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '../../..');
const src = ['48-formats-documents.js', '52-voiture-3d.js'].map(f => fs.readFileSync(path.join(ROOT, 'src/js', f), 'utf8')).join('\n');
const ctx = vm.createContext({TextDecoder, TextEncoder, Blob, Response, DecompressionStream, DataView, Uint8Array, console, Error, Map, Set, Float64Array, Math, Number, Date, setTimeout, performance, $: () => null});
const api = vm.runInContext(src + '\n;({carPath, carIndexAt, carParseManifest, carApplySettings, getSettings: () => ({v: CAR_V_MAX, s: CAR_STEER_MAX})})', ctx);

let fails = 0, passes = 0;
const check = (label, cond, extra = '') => { if (cond) passes++; else { fails++; console.log('ÉCHEC :', label, extra); } };
const HEAD = 't_ms,lum_gauche,lum_droite,commande_direction,commande_traction';
const lines = rows => HEAD + '\n' + rows.map(r => r.join(',')).join('\n');

// 1. Marche avant droite : 2 s à commande 1, direction 0
let r = api.carPath(lines(Array.from({length: 21}, (_, i) => [i * 100, 500, 500, 0, 1])));
check('Avant : ok', r.ok, JSON.stringify(r.err));
const last = r.pts[r.pts.length - 1];
check('Avant : durée 2 s', Math.abs(r.duree - 2) < 1e-9, String(r.duree));
check('Avant : z = -v·t', Math.abs(last.z + api.getSettings().v * 2) < 1e-9, String(last.z));
check('Avant : x et lacet nuls', Math.abs(last.x) < 1e-12 && Math.abs(last.phi) < 1e-12, JSON.stringify(last));

// 2. Braquage à gauche (sens positif) : le lacet augmente
r = api.carPath(lines(Array.from({length: 21}, (_, i) => [i * 100, 500, 500, 1, 1])));
check('Braquage : lacet positif', r.ok && r.pts[r.pts.length - 1].phi > 0, JSON.stringify(r.pts && r.pts[r.pts.length - 1]));
check('Braquage : angle de roue = maximum', Math.abs(r.pts[5].delta - api.getSettings().s) < 1e-12);

// 3. Normalisation : commandes en 0..255 ramenées à [-1 ; 1]
r = api.carPath(lines(Array.from({length: 11}, (_, i) => [i * 100, 1, 1, 0, 255])));
check('Normalisation : kT = 1/255', r.ok && Math.abs(r.kT - 1 / 255) < 1e-12, String(r.kT));
check('Normalisation : 1 s à pleine vitesse', r.ok && Math.abs(-r.pts[10].z - api.getSettings().v) < 1e-9, String(r.pts[10].z));

// 4. Décimales à la française et point-virgule
const fr = '\uFEFF' + HEAD.replace(/,/g, ';') + '\n' + Array.from({length: 11}, (_, i) => [i * 100, '1', '1', '0', '0,5'].join(';')).join('\n');
r = api.carPath(fr);
check('Format français : ok', r.ok, JSON.stringify(r.err));
check('Format français : vitesse 0,5', r.ok && Math.abs(r.pts[10].z + api.getSettings().v * 0.5) < 1e-9, String(r.pts && r.pts[10].z));

// 5. Colonnes absentes : message explicite
r = api.carPath('t_ms,lum_gauche\n0,1\n100,2');
check('Colonnes : refus', !!r.err && r.err.includes('commande_traction'), JSON.stringify(r));

// 6. Recherche de pose : indice du dernier point <= s
const pts = [{s: 0}, {s: 0.1}, {s: 0.2}, {s: 0.5}];
check('Recherche : 0,25 s -> indice 2', api.carIndexAt(pts, 0.25) === 2);
check('Recherche : au-delà de la fin -> dernier', api.carIndexAt(pts, 9) === 3);
check('Recherche : avant le début -> 0', api.carIndexAt(pts, -1) === 0);

// 7. Projet : manifeste valide, réglages par défaut, bornes et chemins
const okM = api.carParseManifest(JSON.stringify({format: 'nexus-projet-voiture', nom: 'Essai', donnees: 'donnees/essai.csv', voiture: {vitesse_max_ms: 0.25, braquage_max_deg: 20, empattement_m: 0.1, rayon_roue_m: 0.02}}));
check('Projet : manifeste valide', okM.ok && okM.reglages.vmax === 0.25 && okM.reglages.braquage === 20, JSON.stringify(okM));
const okD = api.carParseManifest(JSON.stringify({format: 'nexus-projet-voiture', donnees: 'donnees/x.csv'}));
check('Projet : réglages absents -> valeurs par défaut', okD.ok && Math.abs(okD.reglages.vmax - 0.3) < 1e-12 && okD.modele === null, JSON.stringify(okD));
check('Projet : mauvais format refusé', !!api.carParseManifest('{"format":"autre","donnees":"a.csv"}').err);
check('Projet : JSON invalide refusé', !!api.carParseManifest('{pas du json').err);
check('Projet : chemin qui remonte refusé', !!api.carParseManifest('{"format":"nexus-projet-voiture","donnees":"../secret.csv"}').err);
check('Projet : réglage hors bornes refusé', !!api.carParseManifest('{"format":"nexus-projet-voiture","donnees":"a.csv","voiture":{"vitesse_max_ms":50}}').err);
api.carApplySettings(okM.reglages);
check('Projet : réglages appliqués', Math.abs(api.getSettings().v - 0.25) < 1e-12 && Math.abs(api.getSettings().s - 20 * Math.PI / 180) < 1e-12);
api.carApplySettings(okD.reglages);

console.log(`Voiture 3D : ${passes} vérification(s) réussie(s), ${fails} échec(s).`);
process.exit(fails ? 1 : 0);
