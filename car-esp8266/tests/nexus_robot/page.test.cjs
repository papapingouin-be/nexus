// La page, reliée au vrai firmware dans l'aperçu, sur ordinateur et téléphone (Playwright).
//   node tests/nexus_robot/page.test.cjs [dossier de captures] [ordinateur|telephone]
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const FICHIER = pathToFileURL(path.join(__dirname, '../../../docs/robot-esp-apercu.html')).href;
const captures = process.argv[2];

(async () => {
  const nav = await chromium.launch();
  let bilan = 0;
  for (const [nom, options] of [['ordinateur', { viewport: { width: 1440, height: 900 } }], ['telephone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }]].filter(o => !process.argv[3] || o[0] === process.argv[3])) {
    const page = await (await nav.newContext(options)).newPage(), erreurs = [];
    page.on('pageerror', e => erreurs.push(e.message));
    page.on('console', m => { if (m.type() === 'error') erreurs.push(m.text()); });
    const photo = async n => { if (captures) await page.evaluate(() => scrollTo(0, 0));
      if (captures) await page.screenshot({ path: path.join(captures, `${nom}-${n}.png`), fullPage: nom === 'ordinateur' }); };
    const ok = async (quoi, f) => { await f(); bilan++; console.log(`ok  ${nom} : ${quoi}`); };
    const flux = () => page.evaluate(() => ({ F, E }));
    const attendre = (f, a) => page.waitForFunction(f, a, { timeout: 60000 });
    // Attend en temps du robot : l'ESP virtuel peut tourner moins vite que l'horloge.
    const laisser = async ms => { const t = await page.evaluate(() => F.t); await attendre(x => F.t >= x, t + ms); };
    const vue = async v => {
      await page.click(`[data-vue=${v}]`);
      await page.waitForTimeout(500);
      const d = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(d <= 0, `${v} déborde de ${d} px`);
    };
    await page.goto(FICHIER);
    await ok('première mise en route : codes affichés, puis notés', async () => {
      await page.waitForSelector('#premiere:not([hidden])');
      await photo('code');
      await page.click('#notes');
      await page.waitForSelector('#premiere', { state: 'hidden' });
      await page.fill('#prenom', 'Lina');
      await page.click('#prendre');
      await page.waitForSelector('#v-conduire:not([hidden])');
    });
    const piste = page.locator('#piste button[aria-label]');
    if (nom === 'ordinateur') await piste.click();
    else await page.addStyleTag({ content: '#piste{display:none}' });  // la vraie page n'a pas ce panneau
    await ok('manette : la voiture avance puis s\'arrête', async () => {
      await page.locator('#manche').scrollIntoViewIfNeeded();
      const b = await page.locator('#manche').boundingBox();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
      await page.mouse.move(b.x + b.width / 2, b.y + 20, { steps: 4 });
      await attendre(() => F.e.some(e => e[5] > 40) || H.at(-1)[5] > 40);
      await page.mouse.up();
      await attendre(() => H.at(-1)[5] === 0);
      await page.keyboard.down('ArrowUp');
      await attendre(() => H.at(-1)[5] > 40);
      await page.keyboard.up('ArrowUp');
      await attendre(() => H.at(-1)[5] === 0);
    });
    await ok('réseau PPO : il conduit, la décision s\'affiche, la main reprend, STOP', async () => {
      await page.evaluate(() => NEXUS_VIRTUEL.voiture.placer(3, false));
      await page.click('[data-cerveau=reseau]');
      await attendre(() => F.c === 3 && H.at(-1)[7] < 9);
      await page.waitForTimeout(6000);
      assert.ok(await page.evaluate(() => NEXUS_VIRTUEL.voiture.e.error) < .05);
      await photo('reseau');
      await page.click('[data-ecran="1"]'); await page.waitForTimeout(400); await photo('carte');
      const accord = await page.evaluate(async () => {
        // La page refait le calcul du robot : les deux doivent choisir la même action.
        let n = 0, m = 0;
        for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 90)); const z = H.at(-1); if (F.c === 3 && z[7] < 9) { n++; m += meilleur(penserPolitique(z[3] / 100, z[4] / 100).p) === z[7]; } }
        return m / n;
      });
      assert.ok(accord > .9, `accord ${accord}`);
      await page.keyboard.press('Space');
      await attendre(() => F.c === 0 && H.at(-1)[5] === 0);
    });
    await ok('apprendre : montrer, entraîner sur l\'ESP, laisser conduire', async () => {
      await vue('apprendre');
      await page.click('#montrer');
      await attendre(() => E.ia.montrer);
      // Conducteur simulé à travers la même fonction que la manette.
      await page.evaluate(async () => {
        const v = NEXUS_VIRTUEL.voiture, T = RobotLab.track, d = v.c.wheelbase + v.c.sensorAhead;
        v.placer(3, false);
        const fin = Date.now() + 26000;
        while (Date.now() < fin) {
          const e = v.e, x = e.x + d * Math.cos(e.h), y = e.y + d * Math.sin(e.h), n = T.near(x, y), p = T.at(n.pos), s = -(p.x - x) * Math.sin(e.h) + (p.y - y) * Math.cos(e.h);
          poser(s > .006 ? 1 : s < -.006 ? -1 : 0, 1, true);
          await new Promise(r => setTimeout(r, 40));
        }
        poser(0, 0, false);
      });
      await page.click('#montrer');
      await attendre(() => !E.ia.montrer);
      await page.click('#entrainer');
      await attendre(() => E.ia.entraine && !E.ia.cours);
      await page.evaluate(() => NEXUS_VIRTUEL.voiture.placer(3, false));
      await page.click('[data-lancer=appris]');
      await page.waitForTimeout(5000);
      await photo('apprendre');
      assert.equal((await flux()).F.c, 5);
      await page.click('#stop');
      await attendre(() => F.c === 0);
      await page.click('[data-lancer=voisins]');
      await attendre(() => F.c === 4);
      await vue('conduire'); await page.waitForTimeout(500); await photo('voisins');
      await page.click('#stop');
    });
    await ok('programmer : éditer, envoyer, lancer, importer de RobotLab', async () => {
      await vue('programmer');
      await page.click('text=+ arrêt');
      await page.click('#editeur .bloc.stop-b button:last-child');
      await page.click('#envoyerBlocs');
      await attendre(() => E.blocs > 0);
      await page.click('#envoyerSeq');
      await attendre(() => E.pas === 5);
      await photo('programmer');
      await page.click('[data-lancer=blocs]');
      await page.waitForTimeout(900); await photo('blocs');
      assert.equal((await flux()).F.c, 1);
      await page.click('#stop');
      const politique = await page.evaluate(() => ({ format: 'nexus-robot-policy-v2', algorithm: 'neuro', config: { ...RobotLab.defaults, mode: 2, history: 1, hidden: 6 }, network: { n: 6, h: 6, out: 9, w: Array.from({ length: 6 * 7 + 9 * 7 }, (_, i) => Math.sin(i)) } }));
      await page.setInputFiles('#fichier', { name: 'robot-policy-v2.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(politique)) });
      await attendre(() => E.reseau.caches === 6);
      const regles = { format: 'nexus-robot-program-v3', blocks: { rules: [{ sensor: 'left', op: '<', threshold: 40, drive: 50, steer: -100 }], fallback: { drive: 50, steer: 20 } } };
      await page.setInputFiles('#fichier', { name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(regles)) });
      await attendre(() => prog[0].branches.length === 1 && blocsRobot?.[0].branches.length === 1);
      const bly = { format: 'nexus-blockly-v3', workspace: { blocks: { blocks: [{ type: 'robot_loop', inputs: { BODY: { block: { type: 'controls_if', extraState: { hasElse: true }, inputs: { IF0: { block: { type: 'logic_compare', fields: { OP: 'LT' }, inputs: { A: { block: { type: 'robot_sensor', fields: { NAME: 'right' } } }, B: { block: { type: 'math_number', fields: { NUM: 45 } } } } } }, DO0: { block: { type: 'robot_motors', inputs: { M1: { shadow: { type: 'math_number', fields: { NUM: 30 } } }, M2: { shadow: { type: 'math_number', fields: { NUM: 100 } } } } } }, ELSE: { block: { type: 'robot_stop' } } } } } } }] } } };
      await page.setInputFiles('#fichier', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bly)) });
      await attendre(() => blocsRobot?.[0].otherwise[0]?.t === 'stop');
    });
    await ok('professeur : consigne, blocage, étalonnage, Wi-Fi', async () => {
      await vue('prof');
      await page.fill('#texteConsigne', 'Apprends-lui le virage de gauche <b>'); await page.click('#envoyerConsigne');
      await page.waitForSelector('#consigne:not([hidden])');
      assert.match(await page.textContent('#consigne'), /<b>/);
      await page.click('#etalonner'); await page.waitForTimeout(4000); await photo('prof');
      await page.click('#etalonner'); await attendre(() => E.etal.fait);
      await page.click('#scanner'); await page.waitForSelector('#reseaux button', { timeout: 15000 });
      await page.click('#reseaux button'); await page.fill('#passe', 'nexus-atelier'); await page.click('#rejoindre');
      await attendre(() => E.wifi.lien === 2);
      assert.match(await page.textContent('#wifiInfo'), /192\.168\.1\.37/);
    });
    await ok('banc : oscilloscope, anomalie, signaux, sorties', async () => {
      await page.click('[data-profil="1"]');
      await page.waitForSelector('[data-vue=banc]'); await vue('banc');
      await page.waitForTimeout(2500);
      await page.click('#normal'); await attendre(() => F.b.nn >= 14); await page.click('#normal');
      for (const [f, n] of [['sinus', 'moteur lent'], ['rapide', 'moteur vite'], ['calme', 'arrêt']]) {
        await page.evaluate(q => { const s = document.querySelector('#piste select'); s.value = q; s.onchange(); }, f);
        await laisser(1500);
        await page.fill('#nomClasse', n); await page.click('#montrerClasse'); await laisser(700);
        await attendre(q => E.ia.classes.some(c => c.nom === q) && !F.b.r, n);
      }
      await page.evaluate(() => { const s = document.querySelector('#piste select'); s.value = 'rapide'; s.onchange(); });
      await laisser(1500);
      const { F: f, E: e } = await flux();
      assert.equal(e.ia.classes[f.b.k].nom, 'moteur vite');
      assert.match(await page.textContent('#etatNormal'), /ANOMALIE/);
      await page.click('[data-n="0"]'); await attendre(() => F.b.o[0] === 50);
      await photo('banc');
    });
    await ok('acquisition : série lancée puis arrêtée', async () => {
      await vue('prof'); await page.click('[data-profil="2"]');
      await page.waitForSelector('[data-vue=acquisition]'); await vue('acquisition');
      await page.selectOption('#periode', '50'); await page.click('#acqGo'); await attendre(() => +document.getElementById('acqN').textContent > 25);
      await photo('acquisition');
      await page.click('#acqGo'); await attendre(() => !E.acq.cours && E.acq.lignes > 20 && E.acq.serie);
    });
    assert.deepEqual(erreurs, []);
    console.log(`ok  ${nom} : aucune erreur JavaScript`);
  }
  await nav.close();
  console.log(`${bilan} parcours réussis`);
})().catch(e => { console.error(e); process.exit(1); });
