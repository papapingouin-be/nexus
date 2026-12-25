// Construit tout ce qui se déduit des sources :
//   firmware/nexus_robot/page.h        page (page/*) compressée
//   firmware/nexus_robot/ppo_livre.h   réseau PPO de démonstration de RobotLab
//   outils/build/esp.js                firmware compilé en WebAssembly (option --virtuel, avec emscripten)
//   docs/robot-esp-apercu.html         la page et l'ESP virtuel dans un seul fichier (racine du dépôt)
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { RACINE, reseauxLivres, textePolitique } from './robotlab.mjs';

const ICI = path.join(RACINE, 'car-esp8266');
const FW = path.join(ICI, 'firmware/nexus_robot');
const lire = f => readFileSync(path.join(ICI, f), 'utf8');

const css = lire('page/style.css'), js = lire('page/app.js');
const page = lire('page/index.html')
  .replace('/*STYLE*/', () => css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s+/gm, '').replace(/\n+/g, '\n'))
  .replace('/*APP*/', () => js.replace(/^\s*\/\/.*$/gm, '').replace(/^\s+/gm, '').replace(/\n+/g, '\n'));
const gz = gzipSync(Buffer.from(page), { level: 9 });
gz[9] = 0xff;  // système d'origine : inconnu, pour un résultat identique partout
const etag = createHash('sha1').update(page).digest('hex').slice(0, 12);
const octets = [];
for (let i = 0; i < gz.length; i += 24) octets.push([...gz.subarray(i, i + 24)].join(','));
writeFileSync(path.join(FW, 'page.h'), `// Fichier produit par outils/construire.mjs à partir de page/. Ne pas modifier.
#pragma once
#include <Arduino.h>
static const char PAGE_ETAG[] = "\\"${etag}\\"";
static const size_t PAGE_GZ_LEN = ${gz.length};
static const uint8_t PAGE_GZ[] PROGMEM = {
${octets.join(',\n')}};
`);

const texte = textePolitique(reseauxLivres().find(p => p.config.mode === 2), 'PPO de RobotLab, 2 LDR');
const [l1, l2, l3, poids] = texte.split('\n');
writeFileSync(path.join(FW, 'ppo_livre.h'), `// Fichier produit par outils/construire.mjs : réseau PPO de démonstration de RobotLab. Ne pas modifier.
#pragma once
#include <Arduino.h>
static const char PPO_LIVRE[] PROGMEM =
    ${JSON.stringify(`${l1}\n${l2}\n${l3}\n`)}
${poids.match(/.{1,96}/g).map(l => `    "${l}"`).join('\n')};
`);
console.log(`page : ${page.length} octets, ${gz.length} compressés`);

const build = path.join(ICI, 'outils/build');
if (process.argv.includes('--virtuel')) {
  mkdirSync(build, { recursive: true });
  const cpp = 'codes programme sequence politique etalonnage ia signal_a0 materiel stockage robot liaison api'.split(' ');
  execFileSync('em++', ['-Os', '-std=gnu++17', '-Wall', '-Wextra', '-I', path.join(ICI, 'outils/esp-virtuel'), '-I', FW,
    path.join(ICI, 'outils/esp-virtuel/virtuel.cpp'), ...cpp.map(f => path.join(FW, f + '.cpp')),
    '-o', path.join(build, 'esp.js'), '-sSINGLE_FILE=1', '-sMODULARIZE=1', '-sEXPORT_NAME=EspVirtuel',
    '-sENVIRONMENT=web,node', '-sALLOW_MEMORY_GROWTH=1', '-sEXPORTED_RUNTIME_METHODS=cwrap,HEAPU8,UTF8ToString,stringToUTF8,lengthBytesUTF8',
    '-sEXPORTED_FUNCTIONS=_malloc,_free'], { stdio: 'inherit' });
}
if (existsSync(path.join(build, 'esp.js')) && existsSync(path.join(ICI, 'page/apercu.js'))) {
  const sur = s => s.replace(/<\/script/g, '<\\/script');
  const avant = `<script>${sur(readFileSync(path.join(build, 'esp.js'), 'utf8'))}</script>\n`
    + `<script>${sur(readFileSync(path.join(RACINE, 'robot-lab/src/engine.js'), 'utf8'))}</script>\n`
    + `<script>${sur(lire('outils/virtuel.js'))}</script>\n<script>${sur(lire('page/apercu.js'))}</script>\n`;
  const html = page.replace('<script>', () => avant + '<script>');
  writeFileSync(path.join(RACINE, 'docs/robot-esp-apercu.html'), html);
  console.log(`aperçu : ${html.length} octets`);
}
