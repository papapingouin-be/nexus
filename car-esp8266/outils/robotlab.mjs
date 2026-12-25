// Accès aux sources de RobotLab (robot-lab/src) depuis les outils et les tests du robot.
// Rien n'est recopié : le moteur et les réseaux livrés sont lus à leur place.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const LAB = path.join(RACINE, 'robot-lab/src');

/** Moteur de simulation de RobotLab (piste, voiture, capteurs, réseaux). */
export function moteur() {
  return createRequire(import.meta.url)(path.join(LAB, 'engine.js'));
}

/** Réseaux PPO de démonstration livrés dans RobotLab. */
export function reseauxLivres() {
  const s = readFileSync(path.join(LAB, 'viewer.js'), 'utf8');
  const debut = s.indexOf('const demoPolicies=');
  const fin = s.indexOf('];\n', debut) + 1;
  if (debut < 0 || fin <= 0) throw new Error('demoPolicies introuvable dans RobotLab');
  return JSON.parse(s.slice(debut + 'const demoPolicies='.length, fin));
}

/** Interpréteur de blocs de RobotLab : renvoie evaluate(programme, capteurs) → [m1, m2] entre -1 et 1. */
export function interpreteurBlocs() {
  const s = readFileSync(path.join(LAB, 'viewer.js'), 'utf8');
  const debut = s.indexOf('function ui(r,c){if(r.t==="num"');
  const fin = s.indexOf('window.RobotBlocks={create', debut);
  const m = /evaluate\((\w),(\w)\)\{(let v=\[0,0\];return Jm\([^}]*?\/100:0\))\}/.exec(s.slice(fin));
  if (debut < 0 || fin < 0 || !m) throw new Error('RobotBlocks.evaluate introuvable dans RobotLab');
  return new Function(`${s.slice(debut, fin)};return (${m[1]},${m[2]})=>{${m[3]}}`)();
}

const hex = v => {
  const b = new DataView(new ArrayBuffer(4));
  b.setFloat32(0, v);
  return b.getUint32(0).toString(16).padStart(8, '0');
};

/** Réseau de RobotLab (robot-policy-v2) dans le format lu par le firmware (politique.h). */
export function textePolitique(p, nom) {
  const { mode, history, maxSpeed } = p.config, { h, out, w } = p.network;
  return `NX-POLITIQUE 2\n${mode} ${history} ${h} ${out} ${maxSpeed}\n${nom}\n${w.map(hex).join('')}`;
}
