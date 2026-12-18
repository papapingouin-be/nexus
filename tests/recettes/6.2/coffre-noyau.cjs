// Recette du noyau de coffre : aller-retour, mauvaise phrase, altération, format.
// Usage : node tests/recettes/6.2/coffre-noyau.cjs
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const {webcrypto} = require('crypto');
const src = fs.readFileSync(path.join(__dirname, '../../../src/js/48-coffre-noyau.js'), 'utf8');
const ctx = {crypto: webcrypto, TextEncoder, TextDecoder, atob, btoa, JSON, Uint8Array, Error, console};
vm.createContext(ctx);
vm.runInContext(src + '\n;this.vaultEncrypt = vaultEncrypt; this.vaultDecrypt = vaultDecrypt;', ctx);
const {vaultEncrypt, vaultDecrypt} = ctx;
let fails = 0;
const ok = (cond, label) => { console.log((cond ? 'OK   ' : 'ECHEC ') + label); if (!cond) fails++; };
(async () => {
  const secrets = [{name: 'moodle-dev', value: 'jeton-test-123'}];
  const file = await vaultEncrypt('phrase-de-test-1', secrets);
  ok(!file.includes('jeton-test-123'), 'le fichier ne contient pas le secret en clair');
  const back = await vaultDecrypt('phrase-de-test-1', file);
  ok(JSON.stringify(back) === JSON.stringify(secrets), 'aller-retour : le secret est retrouvé');
  let wrong = false;
  try { await vaultDecrypt('mauvaise-phrase', file); } catch (e) { wrong = true; }
  ok(wrong, 'mauvaise phrase : refusée');
  const tampered = JSON.parse(file); tampered.data = tampered.data.slice(0, -4) + 'AAAA';
  let altered = false;
  try { await vaultDecrypt('phrase-de-test-1', JSON.stringify(tampered)); } catch (e) { altered = true; }
  ok(altered, 'fichier altéré : refusé (GCM)');
  let short = false;
  try { await vaultEncrypt('court', secrets); } catch (e) { short = true; }
  ok(short, 'phrase trop courte : refusée');
  const f2 = await vaultEncrypt('phrase-de-test-1', secrets);
  ok(f2 !== file, 'deux écritures ne donnent pas le même fichier (sel et IV aléatoires)');
  console.log(fails ? fails + ' échec(s)' : 'Toutes les vérifications passent');
  process.exit(fails ? 1 : 0);
})();
