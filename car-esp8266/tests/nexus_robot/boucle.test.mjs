// Le vrai firmware, compilé en WebAssembly, conduit la voiture de RobotLab à travers ses broches et son API.
//   node outils/construire.mjs --virtuel && node tests/nexus_robot/boucle.test.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { moteur, reseauxLivres, textePolitique } from '../../outils/robotlab.mjs';
const require = createRequire(import.meta.url);
const Virtuel = require('../../outils/build/esp.js');
const { Esp, Voiture } = require('../../outils/virtuel.js');
const lab = moteur();

let bilan = 0;
const filtre = process.argv[2] || '';  // un seul essai : node … boucle.test.mjs apprentissage
const test = async (nom, f) => { if (!nom.includes(filtre)) return; await f(); bilan++; console.log('ok  ' + nom); };
const neuf = async (options = {}) => {
  const m = await Virtuel({ print: () => {}, ...options });
  const esp = new Esp(m);
  const premiere = JSON.parse(esp.requete('GET', '/api/etat').texte);
  const cle = { eleve: premiere.codeEleve, prof: premiere.codeProf };
  const api = (methode, chemin, params = {}, corps, qui = 'eleve', id = 'a1') => {
    const q = new URLSearchParams({ c: cle[qui] || '', i: id, nom: 'Lina', ...params });
    const r = esp.requete(methode, `${chemin}?${q}`, corps);
    return { statut: r.statut, texte: r.texte, json: r.type === 'application/json' ? JSON.parse(r.texte) : null };
  };
  return { m, esp, api, cle };
};
const ok = r => { assert.equal(r.statut, 200, r.texte); return r; };

// La page garde le contact pendant que la voiture roule.
function rouler(v, api, { agir } = {}) {
  let k = 0;
  while (!v.e.done) {
    if (agir) agir(v.e);
    else if (k % 20 === 0) api('GET', '/api/flux');
    v.pas();
    k++;
  }
  return v.e.reason;
}
// Conducteur simulé : il voit la ligne avec 150 ms de retard.
function conducteur(c) {
  const q = [], T = lab.track, d = c.wheelbase + c.sensorAhead;
  return e => {
    const x = e.x + d * Math.cos(e.h), y = e.y + d * Math.sin(e.h), n = T.near(x, y), p = T.at(n.pos);
    q.push(-(p.x - x) * Math.sin(e.h) + (p.y - y) * Math.cos(e.h));
    const s = q.length > 3 ? q.shift() : q[0];
    return s > .006 ? 1 : s < -.006 ? -1 : 0;
  };
}

await test('identité, codes et état complet', async () => {
  const { api, cle } = await neuf();
  const e = ok(api('GET', '/api/etat')).json;
  assert.equal(e.nom, 'ROBOT_A1B2C3');
  assert.match(cle.eleve, /^[A-Z2-9]{6}$/);
  assert.notEqual(cle.eleve, cle.prof);
  assert.equal(e.role, 1);
  assert.equal(e.reseau.caches, 12);
  ok(api('POST', '/api/reglage', { cle: 'codesNotes', v: 1 }));
  assert.equal(api('GET', '/api/etat').json.codeProf, undefined);
  assert.equal(api('GET', '/api/etat', {}, null, 'prof').json.codeProf, cle.prof);
});

await test('droits : code, volant, blocage par le professeur, arrêt pour tous', async () => {
  const { esp, api } = await neuf();
  assert.equal(api('POST', '/api/commande', { m1: 50, m2: 0 }, null, 'personne').statut, 403);
  ok(api('POST', '/api/commande', { m1: 50, m2: -100 }));
  esp.avancer(100);
  assert.deepEqual(esp.moteurs(), [.5, -1]);
  assert.equal(api('POST', '/api/commande', { m1: 50 }, null, 'eleve', 'b2').statut, 423);
  ok(api('GET', '/api/flux', {}, null, 'eleve', 'b2'));
  ok(api('POST', '/api/volant', { a: 'b2' }, null, 'prof', 'c3'));
  assert.equal(api('POST', '/api/commande', { m1: 50 }).statut, 423);
  ok(api('POST', '/api/commande', { m1: 50, m2: 0 }, null, 'eleve', 'b2'));
  ok(api('POST', '/api/stop', {}, null, 'personne', 'zz'));
  esp.avancer(60);
  assert.deepEqual(esp.moteurs(), [0, 0]);
  assert.equal(api('POST', '/api/reglage', { cle: 'profil', v: 1 }).statut, 403);
  ok(api('POST', '/api/reglage', { cle: 'verrou', v: 1 }, null, 'prof', 'c3'));
  assert.equal(api('POST', '/api/commande', { m1: 50 }, null, 'eleve', 'b2').statut, 423);
});

await test('la conduite à la main s\'arrête sans nouvelle commande, le cerveau sans contact', async () => {
  const { esp, api } = await neuf();
  esp.lumiere(.94, .94);
  ok(api('POST', '/api/commande', { m1: 100, m2: 0 }));
  esp.avancer(300);
  assert.equal(esp.moteurs()[0], 1);
  esp.avancer(500);
  assert.equal(esp.moteurs()[0], 0);
  ok(api('POST', '/api/cerveau', { quoi: 'reseau' }));
  for (let i = 0; i < 10; i++) { esp.avancer(1000); api('GET', '/api/flux'); }
  assert.equal(api('GET', '/api/flux').json.c, 3);
  esp.avancer(5200);
  assert.deepEqual(esp.moteurs(), [0, 0]);
  assert.match(api('GET', '/api/etat').json.message, /contact/);
});

await test('réglages : inversion, limite de puissance', async () => {
  const { esp, api } = await neuf();
  ok(api('POST', '/api/reglage', { cle: 'inverse', v: 2 }, null, 'prof', 'a1'));
  ok(api('POST', '/api/reglage', { cle: 'puissance', v: 60 }, null, 'prof', 'a1'));
  ok(api('POST', '/api/commande', { m1: 100, m2: 100 }));
  esp.avancer(100);
  assert.deepEqual(esp.moteurs(), [.6, -1]);
});

await test('réseau PPO livré : tours complets sur la piste de RobotLab', async () => {
    const { esp, api } = await neuf();
    let n = 0;
    for (let g = 0; g < 20; g++) {
      const v = new Voiture(esp, lab, { graine: 9000 + g });
      ok(api('POST', '/api/cerveau', { quoi: 'reseau' }));
      if (rouler(v, api) === 'Tour terminé') n++;
      ok(api('POST', '/api/stop'));
    }
    console.log(`      ${n}/20 tours`);
    assert.ok(n >= 16, `${n}/20`);
});

await test('réseau de RobotLab envoyé par la page, relu à l\'identique', async () => {
  const { api } = await neuf();
  const p = reseauxLivres().find(r => r.config.mode === 3), t = textePolitique(p, 'essai "é"');
  ok(api('POST', '/api/charger', { quoi: 'reseau' }, t));
  assert.equal(api('GET', '/api/reseau').texte.split('\n')[3], t.split('\n')[3]);
  assert.equal(api('GET', '/api/etat').json.reseau.nom, 'essai "é"');
  assert.equal(api('POST', '/api/cerveau', { quoi: 'reseau' }).statut, 409);
  assert.equal(api('POST', '/api/charger', { quoi: 'reseau' }, 'NX-POLITIQUE 2\n2 2').statut, 400);
  ok(api('POST', '/api/charger', { quoi: 'livre' }, ''));
  assert.equal(api('GET', '/api/etat').json.reseau.mode, 2);
});

await test('apprentissage par l\'exemple sur le robot, puis conduite seule', async () => {
  let reseau = 0, voisins = 0, total = 0;
  const aides = [];
  for (const graine of [100, 300, 500]) {
    const { esp, api } = await neuf();
    ok(api('POST', '/api/ia', { faire: 'montrer', on: 1 }));
    for (let i = 0; i < 4; i++) {
      const v = new Voiture(esp, lab, { graine: graine + i * 7 }), h = conducteur(v.c);
      rouler(v, api, { agir: e => ok(api('POST', '/api/commande', { m1: 60, m2: 100 * h(e) })) });
    }
    ok(api('POST', '/api/stop'));
    ok(api('POST', '/api/ia', { faire: 'montrer', on: 0 }));
    ok(api('POST', '/api/ia', { faire: 'entrainer' }));
    let e;
    for (let i = 0; i < 40 && (e = api('GET', '/api/etat').json).ia.cours; i++) esp.avancer(500);
    assert.ok(e.ia.entraine);
    const d = api('GET', '/api/ia').json;
    assert.equal(d.ex.length, e.ia.n);
    assert.equal(d.courbe.length, 60);
    assert.equal(d.w.length, 121 * 8);
    for (const quoi of ['appris', 'voisins']) {
      for (let g = 0; g < 10; g++) {
        const v = new Voiture(esp, lab, { graine: 7000 + g });
        ok(api('POST', '/api/cerveau', { quoi }));
        // Les plus proches voisins s'arrêtent devant une situation inconnue : le conducteur la leur montre.
        const h = conducteur(v.c);
        let aide = 0, etait = false;
        const agir = quoi === 'voisins' && (e => {
          const f = api('GET', '/api/flux').json, m2 = 100 * h(e);
          if (f.aide) {
            if (!etait) aide++;
            ok(api('POST', '/api/commande', { m1: 60, m2 }));
          }
          etait = !!f.aide;
        });
        const r = rouler(v, api, { agir }) === 'Tour terminé';
        if (quoi === 'voisins') aides.push(aide);
        ok(api('POST', '/api/stop'));
        if (quoi === 'appris') { reseau += r; total++; } else voisins += r;
      }
    }
  }
  console.log(`      petit réseau : ${reseau}/${total} tours, plus proches voisins : ${voisins}/${total}, aides demandées par tour : ${aides.join(' ')}`);
  assert.ok(reseau >= total * .8 && voisins >= total * .8);
});

await test('programme par blocs et séquence', async () => {
  const { esp, api } = await neuf();
  ok(api('POST', '/api/charger', { quoi: 'blocs' },
    'NX-BLOCS 1\n( si 2 < g 45 ( m 55 -100 ) < d 45 ( m 55 100 ) ( m 60 0 ) )\n---\n{"body":[]}'));
  assert.deepEqual(api('GET', '/api/blocs').json, { body: [] });
  ok(api('POST', '/api/cerveau', { quoi: 'blocs' }));
  esp.lumiere(.06, .94); esp.avancer(100);
  assert.deepEqual(esp.moteurs(), [.55, -1]);
  esp.lumiere(.94, .94); esp.avancer(100);
  assert.deepEqual(esp.moteurs(), [.6, 0]);
  ok(api('POST', '/api/charger', { quoi: 'sequence' }, 'avancer 500 40\ngauche 500\nstop\n'));
  assert.deepEqual(esp.moteurs(), [0, 0]);
  ok(api('POST', '/api/cerveau', { quoi: 'sequence' }));
  esp.avancer(100);
  assert.deepEqual(esp.moteurs(), [.4, 0]);
  assert.equal(api('GET', '/api/flux').json.pas, 0);
  esp.avancer(500);
  assert.deepEqual(esp.moteurs(), [.4, -1]);
  esp.avancer(700);
  assert.deepEqual(esp.moteurs(), [0, 0]);
  assert.match(api('POST', '/api/charger', { quoi: 'sequence' }, 'avancer 5\nvoler 3').json.erreur, /2/);
});

await test('étalonnage : balayage de la ligne', async () => {
  const { esp, api } = await neuf();
  ok(api('POST', '/api/etalonner', { faire: 'debut' }));
  esp.avancer(500);
  assert.equal(api('POST', '/api/etalonner', { faire: 'fin' }).statut, 409);
  ok(api('POST', '/api/etalonner', { faire: 'debut' }));
  for (let i = 0; i < 6; i++) { esp.lumiere(i % 2 ? .06 : .94, i % 2 ? .94 : .06, 500, 9000); esp.avancer(400); }
  ok(api('POST', '/api/etalonner', { faire: 'fin' }));
  const e = api('GET', '/api/etat').json.etal;
  assert.ok(e.fait && Math.abs(e.clair[0] - 500) < 30 && Math.abs(e.sombre[1] - 9000) < 100, JSON.stringify(e));
});

await test('banc : mesure, anomalie, classement, sorties minutées', async () => {
  let f = 10, amp = 200;
  const { esp, api } = await neuf({ a0: t => 500 + amp * Math.sin(2 * Math.PI * f * t / 1000) + 4 * Math.sin(t * 12.9898) });
  ok(api('POST', '/api/reglage', { cle: 'profil', v: 1 }, null, 'prof', 'a1'));
  esp.avancer(1500);
  let b = api('GET', '/api/flux', { a: 0 }).json.b;
  assert.ok(Math.abs(b.m[3] - 10) < .3, `fréquence ${b.m[3]}`);
  assert.ok(Math.abs(b.m[1] - 200 / Math.SQRT2 * 3300 / 1023) < 15, `efficace ${b.m[1]}`);
  assert.equal(b.v.length, 256);
  ok(api('POST', '/api/ia', { faire: 'normal', on: 1 }));
  esp.avancer(8000);
  ok(api('POST', '/api/ia', { faire: 'normal', on: 0 }));
  esp.avancer(1000);
  assert.ok(api('GET', '/api/flux').json.b.s < 3);
  f = 25; esp.avancer(1500);
  assert.ok(api('GET', '/api/flux').json.b.s > 4);
  const formes = [['lent', 5, 200], ['rapide', 40, 200], ['calme', 10, 5]];
  formes.forEach(([nom, ff, a], k) => {
    f = ff; amp = a; esp.avancer(1000);
    ok(api('POST', '/api/ia', { faire: 'montrer', k, classe: nom }));
    for (let i = 0; i < 6; i++) { f = ff * (1 + .06 * (i - 3)); esp.avancer(750); }
  });
  formes.forEach(([, ff, a], k) => { f = ff * 1.05; amp = a * 1.05; esp.avancer(1500); assert.equal(api('GET', '/api/flux').json.b.k, k); });
  ok(api('POST', '/api/sortie', { n: 0, p: 40, ms: 500 }));
  assert.equal(api('POST', '/api/sortie', { n: 1, p: 40, ms: 500 }).statut, 409);
  assert.deepEqual(esp.sorties(), [40, 0, 0, 0]);
  esp.avancer(520);
  assert.deepEqual(esp.sorties(), [0, 0, 0, 0]);
});

await test('acquisition : série régulière dans la mémoire du robot', async () => {
  const { esp, api } = await neuf({ a0: () => 512 });
  ok(api('POST', '/api/reglage', { cle: 'profil', v: 2 }, null, 'prof', 'a1'));
  ok(api('POST', '/api/acquisition', { faire: 'demarrer', periode: 200 }));
  esp.avancer(20000);
  ok(api('POST', '/api/acquisition', { faire: 'arreter' }));
  const l = api('GET', '/api/acquisition.csv').texte.trim().split('\n');
  assert.equal(l[0], 't_ms,lum_gauche,lum_droite,commande_direction,commande_traction,a0_mv');
  assert.ok(l.length > 95, String(l.length));
  const t = l.slice(1).map(x => +x.split(',')[0]);
  assert.ok(t.slice(1).every((x, i) => Math.abs(x - t[i] - 200) <= 50));
  assert.equal(l[5].split(',')[5], '1651');
});

await test('Wi-Fi : essai refusé puis connexion en client DHCP', async () => {
  const { esp, api } = await neuf();
  ok(api('POST', '/api/wifi', { mode: 'client', ssid: 'Atelier', passe: 'faux' }, null, 'prof', 'a1'));
  esp.avancer(16000);
  let w = api('GET', '/api/etat').json.wifi;
  assert.equal(w.lien, 0); assert.match(w.erreur, /Atelier/);
  ok(api('POST', '/api/wifi', { mode: 'client', ssid: 'Atelier', passe: 'nexus-atelier' }, null, 'prof', 'a1'));
  esp.avancer(4000);
  w = api('GET', '/api/etat').json.wifi;
  assert.deepEqual([w.lien, w.ip, w.ap, w.local], [2, '192.168.1.37', true, 'robot-a1b2c3.local']);
  ok(api('POST', '/api/wifi', { mode: 'ap' }, null, 'prof', 'a1'));
  esp.avancer(1000);
  assert.equal(api('GET', '/api/etat').json.wifi.lien, 0);
});

console.log(`${bilan} essais réussis`);
