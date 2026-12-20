/* =====================================================================
   NEXUS 6.6 · voiture 3D (rejeu) dans la vue Entraînement.
   Charge le robot suiveur (GLB, assets/car/) avec three.js déjà inclus (NXThree) et rejoue le CSV
   chargé dans la vue : colonnes t_ms, commande_traction, commande_direction.
   La trajectoire est SCHÉMATIQUE : la position n'est pas mesurée. Elle est intégrée à partir des
   commandes, avec deux hypothèses écrites (CAR_V_MAX, CAR_STEER_MAX). Pas de capteur simulé,
   pas de collision, pas de contrôle moteur. Si une commande dépasse 1 en valeur absolue, la colonne
   entière est ramenée à [-1 ; 1] par son maximum absolu.
   ===================================================================== */
const CAR_URL = 'assets/car/robot-suiveur.glb';
const CAR_V_MAX = 0.3;                      // m/s pour une commande de traction de 1 : HYPOTHÈSE, non mesurée
const CAR_STEER_MAX = 18 * Math.PI / 180;   // rad pour une commande de direction de 1 (valeur du README du modèle)
const CAR_WHEELBASE = 0.103;                // m, empattement (README du modèle)
const CAR_WHEEL_R = 0.019;                  // m, rayon des roues (README du modèle)
const CAR = {loaded: false, loading: false, renderer: null, scene: null, camera: null, root: null, nodes: null, line: null, path: null, playing: false, raf: 0, t0: 0};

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

function carNote(text, cls = '') { const n = $('carNote'); if (n) { n.textContent = text; n.className = 'mini' + (cls ? ' ' + cls : ''); } }
function carButtons() {
  const ok = CAR.loaded && !!TR.raw;
  if ($('carLoad')) $('carLoad').disabled = CAR.loaded || CAR.loading;
  if ($('carPlay')) $('carPlay').disabled = !CAR.loaded || CAR.playing || !TR.raw;
  if ($('carStop')) $('carStop').disabled = !CAR.playing;
  return ok;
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
    const gltf = await new Promise((ok, ko) => new GLTFLoader().load(CAR_URL, ok, undefined, ko));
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
    carNote('Robot chargé. Choisir un CSV dans Entraînement, puis Rejouer.', 'ok');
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

(function carBind() {
  const b = $('carLoad'); if (!b) return;
  b.onclick = carLoad;
  $('carPlay').onclick = carPlay;
  $('carStop').onclick = () => carStop(false);
  carButtons();
})();
