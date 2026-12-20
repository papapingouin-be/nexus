/* =====================================================================
   NEXUS 6.6 · voiture 3D (rejeu) dans la vue Entraînement, et « Charger le projet ».
   Charge le robot suiveur (GLB, assets/car/ ou celui du projet) avec three.js déjà inclus (NXThree)
   et rejoue le CSV chargé dans la vue : colonnes t_ms, commande_traction, commande_direction.
   La trajectoire est SCHÉMATIQUE : la position n'est pas mesurée. Elle est intégrée à partir des
   commandes, avec des hypothèses écrites (vitesse max, braquage) qu'un projet peut remplacer.
   Pas de capteur simulé, pas de collision, pas de contrôle moteur.
   Un projet est un dossier contenant projet.json (format nexus-projet-voiture), le CSV et, en option, le GLB.
   ===================================================================== */
let CAR_URL = 'assets/car/robot-suiveur.glb';
let CAR_V_MAX = 0.3;                        // m/s pour une commande de traction de 1 : HYPOTHÈSE, non mesurée
let CAR_STEER_MAX = 18 * Math.PI / 180;     // rad pour une commande de direction de 1 (valeur du README du modèle)
let CAR_WHEELBASE = 0.103;                  // m, empattement (README du modèle)
let CAR_WHEEL_R = 0.019;                    // m, rayon des roues (README du modèle)
const CAR = {loaded: false, loading: false, renderer: null, scene: null, camera: null, root: null, nodes: null, line: null, path: null, playing: false, raf: 0, t0: 0, objUrl: null, projectName: ''};

/* Nombre au format français ou anglais ; NaN si non numérique */
function carNum(v) {
  const s = String(v ?? '').trim().replace(',', '.');
  return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s) ? Number(s) : NaN;
}

/* Intègre la trajectoire schématique à partir du CSV. Fonction pure (testée sans DOM).
   Retour : {ok, pts:[{s, x, z, phi, delta, sd}], duree, kT, kS, n} ou {err}. s en secondes depuis le début. */
function carPath(text) {
  const raw = String(text).replace(/^\uFEFF/, ''), rows = csvParse(raw, csvDelim(raw));
  const head = (rows[0] || []).map(h => String(h).trim());
  const need = ['t_ms', 'commande_traction', 'commande_direction'];
  const miss = need.filter(n => !head.includes(n));
  if (miss.length) return {err: 'colonnes absentes : ' + miss.join(', ') + ' (attendu : t_ms, commande_traction, commande_direction)'};
  const [it, ic, id] = need.map(n => head.indexOf(n));
  const body = rows.slice(1).map(r => ({t: carNum(r[it]), tr: carNum(r[ic]), st: carNum(r[id])}))
    .filter(o => Number.isFinite(o.t) && Number.isFinite(o.tr) && Number.isFinite(o.st));
  if (body.length < 2) return {err: 'moins de 2 lignes exploitables'};
  const scale = key => { const m = Math.max(...body.map(o => Math.abs(o[key]))); return m > 1 ? 1 / m : 1; };
  const kT = scale('tr'), kS = scale('st'), t0 = body[0].t;
  let x = 0, z = 0, phi = 0, sd = 0;
  const pts = [{s: 0, x, z, phi, delta: 0, sd}];
  for (let i = 1; i < body.length; i++) {
    const dt = Math.min(0.2, Math.max(0, (body[i].t - body[i - 1].t) / 1000));
    const v = Math.max(-1, Math.min(1, body[i].tr * kT)) * CAR_V_MAX;
    const delta = Math.max(-1, Math.min(1, body[i].st * kS)) * CAR_STEER_MAX;
    phi += v * Math.tan(delta) / CAR_WHEELBASE * dt;          // lacet (bicyclette)
    x += -Math.sin(phi) * v * dt;                              // avant = -Z en repère glTF
    z += -Math.cos(phi) * v * dt;
    sd += v * dt;                                              // distance signée parcourue
    pts.push({s: (body[i].t - t0) / 1000, x, z, phi, delta, sd});
  }
  return {ok: true, pts, duree: pts[pts.length - 1].s, kT, kS, n: body.length};
}

/* Indice du dernier point dont le temps est <= s (recherche dichotomique). */
function carIndexAt(pts, s) {
  if (s >= pts[pts.length - 1].s) return pts.length - 1;
  let lo = 0, hi = pts.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (pts[m].s <= s) lo = m; else hi = m - 1; }
  return lo;
}

/* Lit projet.json. Pure (testée sans DOM). Retour : {ok, nom, donnees, modele, reglages} ou {err}. */
function carParseManifest(text) {
  let m;
  try { m = JSON.parse(String(text).replace(/^\uFEFF/, '')); } catch (e) { return {err: 'projet.json illisible (JSON invalide)'}; }
  if (!m || m.format !== 'nexus-projet-voiture') return {err: 'format inconnu (attendu : nexus-projet-voiture)'};
  const safe = p => typeof p === 'string' && p.length > 0 && !p.startsWith('/') && !p.split('/').includes('..');
  if (!safe(m.donnees)) return {err: 'champ « donnees » absent ou chemin non valide (ex. « donnees/essai.csv »)'};
  if (m.modele !== undefined && m.modele !== null && m.modele !== '' && !safe(m.modele)) return {err: 'champ « modele » : chemin non valide'};
  const s = m.voiture || {};
  const bornes = [
    ['vitesse_max_ms', 'vmax', 0.01, 2], ['braquage_max_deg', 'braquage', 1, 45],
    ['empattement_m', 'empattement', 0.05, 0.3], ['rayon_roue_m', 'rayon', 0.005, 0.1]];
  const reglages = {};
  const base = {vitesse_max_ms: CAR_V_MAX, braquage_max_deg: CAR_STEER_MAX * 180 / Math.PI, empattement_m: CAR_WHEELBASE, rayon_roue_m: CAR_WHEEL_R};
  for (const [cle, nom, lo, hi] of bornes) {
    const v = s[cle] === undefined ? base[cle] : s[cle];
    if (typeof v !== 'number' || !(v >= lo && v <= hi)) return {err: 'réglage « ' + cle + ' » hors de ' + lo + ' à ' + hi};
    reglages[nom] = v;
  }
  return {ok: true, nom: String(m.nom || ''), donnees: m.donnees, modele: m.modele || null, reglages};
}

/* Applique les réglages d'un projet (ou les valeurs par défaut) aux constantes du rejeu. */
function carApplySettings(r) {
  CAR_V_MAX = r.vmax;
  CAR_STEER_MAX = r.braquage * Math.PI / 180;
  CAR_WHEELBASE = r.empattement;
  CAR_WHEEL_R = r.rayon;
}

function carNote(text, cls = '') { const n = $('carNote'); if (n) { n.textContent = text; n.className = 'mini' + (cls ? ' ' + cls : ''); } }
function carButtons() {
  if ($('carLoad')) $('carLoad').disabled = CAR.loaded || CAR.loading;
  if ($('carPlay')) $('carPlay').disabled = !CAR.loaded || CAR.playing || !TR.raw;
  if ($('carStop')) $('carStop').disabled = !CAR.playing;
  if ($('carProj')) $('carProj').disabled = CAR.loading;
}

/* Pose du robot au point p : position et lacet du nœud RobotSuiveur, rotation des roues, braquage. */
function carApply(p) {
  const {THREE} = NXThree, N = CAR.nodes, R = CAR.root;
  R.position.set(p.x, 0, p.z);
  R.rotation.y = p.phi;
  const spin = p.sd / CAR_WHEEL_R, yAxis = new THREE.Vector3(0, 1, 0), xAxis = new THREE.Vector3(1, 0, 0);
  const qSteer = new THREE.Quaternion().setFromAxisAngle(yAxis, p.delta);
  const qSpin = new THREE.Quaternion().setFromAxisAngle(xAxis, spin);
  N.steer_L.o.quaternion.copy(N.steer_L.q).multiply(qSteer);
  N.steer_R.o.quaternion.copy(N.steer_R.q).multiply(qSteer);
  N.front_wheel_L.o.quaternion.copy(N.front_wheel_L.q).multiply(qSpin);
  N.front_wheel_R.o.quaternion.copy(N.front_wheel_R.q).multiply(qSpin);
  N.rear_axle.o.quaternion.copy(N.rear_axle.q).multiply(qSpin);
  // Caméra suiveuse, derrière le robot (+Z local)
  R.updateMatrixWorld(true);
  CAR.camera.position.copy(R.localToWorld(new THREE.Vector3(0, 0.12, 0.35)));
  CAR.camera.lookAt(R.localToWorld(new THREE.Vector3(0, 0.03, -0.1)));
  CAR.renderer.render(CAR.scene, CAR.camera);
}

async function carLoad() {
  if (CAR.loaded || CAR.loading) return;
  if (!window.NXThree) { carNote('Bibliothèque 3D absente de cette version.', 'err'); return; }
  CAR.loading = true; carButtons(); carNote('Chargement du robot suiveur…');
  try {
    const {THREE, GLTFLoader} = NXThree;
    const host = $('carHost');
    const w = host.clientWidth || 480, h = host.clientHeight || 360;
    const renderer = new THREE.WebGLRenderer({antialias: true, alpha: false});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    renderer.setClearColor(0x060b12, 1);
    host.replaceChildren(renderer.domElement);
    host.hidden = false;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, w / h, 0.005, 20);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x223343, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 1.4); key.position.set(0.6, 1.2, 0.8); scene.add(key);
    scene.add(new THREE.GridHelper(1, 20, 0x28617a, 0x143344));
    const gltf = await new Promise((ok, ko) => new GLTFLoader().load(CAR.url || CAR_URL, ok, undefined, ko));
    scene.add(gltf.scene);
    const root = gltf.scene.getObjectByName('RobotSuiveur');
    if (!root) throw new Error('nœud RobotSuiveur absent du GLB.');
    const nodes = {};
    for (const n of ['rear_axle', 'front_wheel_L', 'front_wheel_R', 'steer_L', 'steer_R']) {
      const o = gltf.scene.getObjectByName(n);
      if (!o) throw new Error('nœud absent du GLB : ' + n);
      nodes[n] = {o, q: o.quaternion.clone()};
    }
    Object.assign(CAR, {renderer, scene, camera, root, nodes, loaded: true});
    carApply({x: 0, z: 0, phi: 0, delta: 0, sd: 0});
    carNote(TR.raw ? 'Robot chargé. Rejouer le CSV est prêt.' : 'Robot chargé. Choisir un CSV dans Entraînement, puis Rejouer.', 'ok');
  } catch (e) {
    carNote('Voiture 3D non chargée' + (e && e.message ? ' (' + e.message + ')' : '') + '.', 'err');
  } finally { CAR.loading = false; carButtons(); }
}

function carPlay() {
  if (!CAR.loaded || CAR.playing) return;
  if (!TR.raw) { carNote('Aucun CSV chargé : ouvrir Entraînement et choisir un fichier.', 'err'); carButtons(); return; }
  const p = carPath(TR.raw);
  if (!p.ok) { carNote('Rejeu impossible : ' + p.err, 'err'); carButtons(); return; }
  CAR.path = p;
  // Trajectoire schématique tracée au sol (position non mesurée)
  if (CAR.line) { CAR.scene.remove(CAR.line); CAR.line.geometry.dispose(); }
  const {THREE} = NXThree, arr = new Float32Array(p.pts.length * 3);
  p.pts.forEach((q, i) => { arr[3 * i] = q.x; arr[3 * i + 1] = 0.002; arr[3 * i + 2] = q.z; });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
  CAR.line = new THREE.Line(geo, new THREE.LineBasicMaterial({color: 0xf0a040}));
  CAR.scene.add(CAR.line);
  CAR.playing = true; CAR.t0 = performance.now(); carButtons();
  carNote('Rejeu de ' + p.n + ' lignes sur ' + p.duree.toFixed(1) + ' s · position non mesurée : trajectoire schématique (vitesse max ' + CAR_V_MAX + ' m/s supposée, braquage ±' + Math.round(CAR_STEER_MAX * 180 / Math.PI) + '° supposé).');
  const tick = now => {
    const s = (now - CAR.t0) / 1000;
    carApply(p.pts[carIndexAt(p.pts, s)]);
    if (s >= p.duree) { carStop(true); return; }
    CAR.raf = requestAnimationFrame(tick);
  };
  CAR.raf = requestAnimationFrame(tick);
}

function carStop(finished = false) {
  cancelAnimationFrame(CAR.raf);
  CAR.playing = false; carButtons();
  if (finished) carNote('Rejeu terminé · position non mesurée.', 'ok');
}

/* Charge un projet choisi comme dossier : projet.json, CSV (dans Entraînement), GLB (dans la voiture), réglages. */
async function carProjectPick(files) {
  const map = new Map();
  for (const f of files) {
    const parts = (f.webkitRelativePath || f.name).split('/');
    map.set(parts.slice(1).join('/') || f.name, f);   // on retire le dossier racine
  }
  const mf = map.get('projet.json');
  if (!mf) { carNote('Projet refusé : projet.json absent à la racine du dossier choisi.', 'err'); return; }
  const r = carParseManifest(await mf.text());
  if (!r.ok) { carNote('Projet refusé : ' + r.err, 'err'); return; }
  const csvF = map.get(r.donnees);
  if (!csvF) { carNote('Projet refusé : le CSV « ' + r.donnees + ' » est absent du dossier.', 'err'); return; }
  const glbF = r.modele ? map.get(r.modele) : null;
  if (r.modele && !glbF) { carNote('Projet refusé : le modèle « ' + r.modele + ' » est absent du dossier.', 'err'); return; }
  carStop(false);
  carApplySettings(r.reglages);
  trLoad(await csvF.text(), csvF.name, null);
  if (glbF) {
    if (CAR.objUrl) URL.revokeObjectURL(CAR.objUrl);
    CAR.objUrl = URL.createObjectURL(glbF); CAR.url = CAR.objUrl;
  } else { CAR.url = CAR_URL; }
  if (CAR.renderer) { CAR.renderer.dispose(); }
  Object.assign(CAR, {loaded: false, renderer: null, scene: null, camera: null, root: null, nodes: null, line: null, projectName: r.nom || csvF.name});
  await carLoad();
  if (CAR.loaded) carNote('Projet « ' + CAR.projectName + ' » chargé : ' + TR.note + '. Rejouer le CSV est prêt.', 'ok');
  carButtons();
}

(function carBind() {
  const b = $('carLoad'); if (!b) return;
  b.onclick = carLoad;
  $('carPlay').onclick = carPlay;
  $('carStop').onclick = () => carStop(false);
  $('carProj').onclick = () => $('carProjPick').click();
  $('carProjPick').onchange = e => { const fs = Array.from(e.target.files || []); e.target.value = ''; if (fs.length) carProjectPick(fs); };
  carButtons();
})();
