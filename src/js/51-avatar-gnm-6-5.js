/* =====================================================================
   NEXUS 6.5 · onglet Avatar : tête GNM (Google, Apache-2.0) chargée avec three.js.
   Le GLB runtime est servi à côté de la page (assets/avatar/). En cas d'échec, la vue
   affiche « Avatar 3D non chargé » avec la raison ; le chat reste utilisable.
   Pas de synthèse vocale dans cette version : les visèmes sont réglés à la main.
   Pas d'animation décorative : la scène est redessinée seulement quand elle change.
   ===================================================================== */
const AVG = {loaded: false, loading: false, renderer: null, scene: null, camera: null, mesh: null, dict: null};
const AVG_URL = 'assets/avatar/gnm-neutral.runtime.glb';
function avgStatus(text, cls = '') { const s = $('avStatus'); if (s) { s.textContent = text; s.className = 'av-status ' + cls; } }
function avgFallback(reason) {
  $('avHost').hidden = true;
  $('avHostEmpty').hidden = false;
  $('avHostEmpty').textContent = 'Avatar 3D non chargé : ' + reason + ' Le chat reste utilisable.';
  $('avLoadBtn').disabled = false;
  avgStatus('Avatar 3D non chargé.', 'err');
}
function avgRender() { if (AVG.renderer) AVG.renderer.render(AVG.scene, AVG.camera); }
function avgSetMorph(name, value) {
  const m = AVG.mesh; if (!m || !AVG.dict || !(name in AVG.dict)) return false;
  m.morphTargetInfluences[AVG.dict[name]] = value;
  avgRender();
  return true;
}
async function avgLoad(url = AVG_URL) {
  if (AVG.loaded || AVG.loading) return;
  if (!window.NXThree) { avgFallback('bibliothèque 3D absente de cette version.'); return; }
  AVG.loading = true; avgStatus('Chargement de la tête de test…');
  try {
    const {THREE, GLTFLoader, MeshoptDecoder} = NXThree;
    const host = $('avHost');
    const w = host.clientWidth || 480, h = host.clientHeight || 360;
    const renderer = new THREE.WebGLRenderer({antialias: true, alpha: false});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    renderer.setClearColor(0x060b12, 1);
    host.replaceChildren(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(22, w / h, 0.01, 10);
    // Tête GNM : y de 0,066 à 0,407 m (metadata.json) ; cadrage sur la tête
    camera.position.set(0, 0.25, 1.1);
    camera.lookAt(0, 0.24, 0);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x223343, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 1.4); key.position.set(0.6, 1.2, 1.5); scene.add(key);
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await new Promise((ok, ko) => loader.load(url, ok, undefined, ko));
    let mesh = null;
    gltf.scene.traverse(o => { if (o.isMesh && o.morphTargetDictionary && !mesh) mesh = o; });
    if (!mesh) throw new Error('aucun maillage à déformations dans le GLB.');
    scene.add(gltf.scene);
    Object.assign(AVG, {renderer, scene, camera, mesh, dict: mesh.morphTargetDictionary, loaded: true});
    $('avHostEmpty').hidden = true; host.hidden = false;
    $('avLoadBtn').disabled = true; $('avVisemeBtn').hidden = false;
    avgRender();
    avgStatus('Tête de test chargée (GNM, Apache-2.0). Déformations réglées à la main, pas de voix.', 'ok');
    if (typeof avgRefreshGuide === 'function') avgRefreshGuide();
  } catch (e) {
    avgFallback(e && e.message ? '(' + e.message + ')' : '');
  } finally { AVG.loading = false; }
}
/* Test des déformations : quatre formes du GLB, puis retour au repos. */
function avgTestMorphs() {
  if (!AVG.loaded) return;
  const seq = [['vowel_AA', 0.9], ['vowel_EE', 0.9], ['vowel_OO', 0.9], ['jawOpen', 0]];
  let i = 0;
  const step = () => {
    if (i > 0) for (const [n] of seq) avgSetMorph(n, 0);
    if (i >= seq.length) { avgStatus('Déformations testées : retour au repos.'); return; }
    const [name, v] = seq[i++];
    avgSetMorph(name, v);
    avgStatus('Test : ' + name + ' = ' + v);
    setTimeout(step, 500);
  };
  step();
}
(function avgBind() {
  const b = $('avLoadBtn'); if (!b) return;
  b.onclick = () => avgLoad();
  $('avVisemeBtn').onclick = avgTestMorphs;
})();
