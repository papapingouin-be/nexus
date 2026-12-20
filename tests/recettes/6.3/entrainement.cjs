// Recette 6.3 : entraînement (perceptron multicouche en JavaScript) sur le jeu synthétique et sur une régression.
// Charge src/js/48 et src/js/49 dans un contexte isolé. Usage : node tests/recettes/6.3/entrainement.cjs
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '../../..');
const src = ['48-formats-documents.js', '49-entrainement.js'].map(f => fs.readFileSync(path.join(ROOT, 'src/js', f), 'utf8')).join('\n');
const ctx = vm.createContext({TextDecoder, TextEncoder, Blob, Response, DecompressionStream, DataView, Uint8Array, console, Error, Map, Float64Array, Math, Number, Date, setTimeout, performance});
const api = vm.runInContext(src + '\n;({trRng, trNum, trParseDataset, trSynth, trTrain, trForward})', ctx);

let fails = 0, passes = 0;
const check = (label, cond, extra = '') => { if (cond) passes++; else { fails++; console.log('ÉCHEC :', label, extra); } };
const cfg = {H: 16, epochs: 80, lr: 0.01, bs: 32, seed: 42, split: 0.2};

(async () => {
  // 1. Jeu synthétique : 600 lignes, trois classes équilibrées, colonnes attendues
  const csv = api.trSynth(600, 7);
  const lines = csv.trim().split('\n');
  check('Synthétique : en-tête', lines[0] === 'rms_g,pic_g,crete,kurtosis,amp_1x,amp_2x,temp_c,etat', lines[0]);
  check('Synthétique : 600 lignes', lines.length === 601, String(lines.length));
  check('Synthétique : déterministe', api.trSynth(600, 7) === csv);
  const ds0 = api.trParseDataset(csv, null);
  check('Parse : cible = etat, classification', ds0.ok && ds0.ds.kind === 'class' && ds0.ds.classes.join() === 'desequilibre,roulement,sain', JSON.stringify(ds0.err || ds0.ds?.classes));
  check('Parse : 7 entrées numériques', ds0.ok && ds0.ds.feats.length === 7, ds0.ds && ds0.ds.feats.join());

  // 2. Entraînement : la précision de validation doit dépasser nettement le hasard (1/3)
  const r = await api.trTrain(ds0.ds, cfg);
  const acc = r.model.final.valAcc;
  console.log('  précision validation (synthétique) =', acc.toFixed(3), ' · époques =', r.hist.length);
  check('Classification synthétique : précision > 0,85', acc > 0.85, String(acc));
  check('Perte validation décroît', r.hist[r.hist.length - 1].valLoss < r.hist[0].valLoss, r.hist[0].valLoss + ' → ' + r.hist[r.hist.length - 1].valLoss);
  check('Découpage 80/20', r.model.split.train + r.model.split.val === 600 && r.model.split.val === 120);

  // 3. Reproductibilité : même graine, mêmes poids
  const r2 = await api.trTrain(ds0.ds, cfg);
  check('Même graine → mêmes poids', JSON.stringify(r2.model.params) === JSON.stringify(r.model.params));

  // 4. Export puis prédiction : trForward sur le modèle exporté donne la même précision que l'entraînement
  const m = JSON.parse(JSON.stringify(r.model));
  let ok = 0; for (const i of r.valIdx) { const p = api.trForward(m, ds0.ds.X[i]); if (p.label === ds0.ds.classes[ds0.ds.Y[i]]) ok++; }
  check('Export : précision recalculée = précision d\'entraînement', Math.abs(ok / r.valIdx.length - acc) < 1e-9, ok / r.valIdx.length + ' vs ' + acc);
  const probs = api.trForward(m, ds0.ds.X[0]).probs;
  check('Probabilités : somme à 1', Math.abs(probs.reduce((a, b) => a + b, 0) - 1) < 1e-9);

  // 5. Arrêt demandé : le modèle partiel est renvoyé, marqué arrêté
  let calls = 0; const rs = await api.trTrain(ds0.ds, {...cfg, epochs: 50}, {stop: () => ++calls > 4});
  check('Arrêt : 4 époques puis arrêt', rs.hist.length === 4 && rs.stopped === true, rs.hist.length + ' ' + rs.stopped);

  // 6. Régression : y = 2x1 - x2 + 0,5 avec une colonne texte ignorée
  let reg = 'x1,nom,x2,y\n'; const rng = api.trRng(3);
  for (let i = 0; i < 300; i++) { const a = rng() * 10 - 5, b = rng() * 4 - 2; reg += a.toFixed(3) + ',pièce' + i + ',' + b.toFixed(3) + ',' + (2 * a - b + 0.5).toFixed(3) + '\n'; }
  const dr = api.trParseDataset(reg, null);
  check('Régression : cible numérique reconnue, colonne texte exclue', dr.ok && dr.ds.kind === 'reg' && dr.ds.excluded.join() === 'nom', dr.err || (dr.ds && dr.ds.kind));
  const rr = await api.trTrain(dr.ds, {...cfg, epochs: 150, lr: 0.02});
  console.log('  R² validation (régression) =', rr.model.final.valR2.toFixed(4), ' · erreur moyenne =', rr.model.final.valMAE.toFixed(3));
  check('Régression : R² > 0,95', rr.model.final.valR2 > 0.95, String(rr.model.final.valR2));
  const pred = api.trForward(JSON.parse(JSON.stringify(rr.model)), [2, 1]).value;
  check('Régression : prédiction proche de 2·2 − 1 + 0,5 = 3,5', Math.abs(pred - 3.5) < 0.6, String(pred));

  // 7. Données refusées avec la raison
  check('Refus : moins de 20 lignes', !api.trParseDataset('a,b\n1,2\n', null).ok && /moins de 20/.test(api.trParseDataset('a,b\n1,2\n', null).err));
  check('Refus : aucune entrée numérique', /aucune colonne numérique/.test(api.trParseDataset('a,b\n' + Array.from({length: 30}, (_, i) => 'x' + i + ',y' + i).join('\n'), null).err || ''));

  console.log(`Recette 6.3 entraînement : ${passes} réussie(s), ${fails} échec(s).`);
  process.exit(fails ? 1 : 0);
})();
