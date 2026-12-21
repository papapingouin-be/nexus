/* =====================================================================
   NEXUS · onglet Avatar : contrôle d'une tête GLB importée.
   Chaque point est vérifié sur le fichier lui-même : en-tête GLB, maillage, formes de clé
   jawOpen et vowel_AA, nombre de triangles, hauteur en mètres, axe vertical, textures.
   Un point manqué affiche une aide courte. Le fichier ne quitte pas le navigateur.
   ===================================================================== */
const AVT = {maxBytes: 30e6, trisMin: 500, trisWarn: 100000, hMin: 0.15, hMax: 0.45};

function avtRow(state, label, help) {
  const mark = {ok: '✓', warn: '◐', bad: '✗', nd: '○'}[state];
  return '<div class="avt-row avt-' + state + '"><b>' + mark + '</b> <span>' + esc(label) + '</span>'
    + (state === 'ok' ? '' : '<small>' + esc(help) + '</small>') + '</div>';
}
function avtShow(rows, summary, cls) {
  const box = $('avHeadCheck'); if (!box) return;
  const ok = rows.filter(r => r.s === 'ok').length;
  box.hidden = false;
  box.innerHTML = '<p class="mini"><b>Contrôle de la tête</b> · ' + ok + ' / ' + rows.length + ' points validés' + (summary ? ' · ' + summary : '') + '</p>'
    + rows.map(r => avtRow(r.s, r.label, r.help)).join('');
  if (cls) avgStatus(summary, cls);
}
/* Renvoie true si la tête peut être chargée (aucun point bloquant). Les points non bloquants sont signalés sans empêcher le chargement. */
async function avtCheckHead(file) {
  const rows = [];
  const add = (s, label, help = '') => rows.push({s, label, help});
  const fail = (msg) => { avtShow(rows, msg, 'err'); return false; };

  /* 1. En-tête GLB 2.0 : « glTF » puis version 2 */
  const head = new DataView(await file.slice(0, 12).arrayBuffer());
  const isGlb = file.size >= 12 && head.getUint32(0, true) === 0x46546C67 && head.getUint32(4, true) === 2;
  if (!isGlb) {
    add('bad', 'Format GLB 2.0 absent', 'Exporter la tête en « glTF 2.0 », format GLB (un seul fichier .glb). Les .fbx, .obj et .gltf séparés ne sont pas acceptés.');
    return fail('Fichier refusé : ce n’est pas un GLB 2.0.');
  }
  add('ok', 'Format GLB 2.0 · ' + bytes(file.size));
  if (file.size > AVT.maxBytes) add('warn', 'Fichier lourd (' + bytes(file.size) + ')', 'Réduire les textures (1024 px) ou le nombre de polygones pour un chargement plus rapide.');

  /* 2. Lecture par le chargeur 3D */
  if (!window.NXThree) {
    add('nd', 'Lecture 3D impossible : bibliothèque absente', 'Recharger la page. Les autres points ne peuvent pas être vérifiés.');
    avtShow(rows, 'contrôle partiel.', 'err');
    return true;
  }
  const {THREE, GLTFLoader, MeshoptDecoder} = NXThree;
  let gltf;
  try {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const buf = await file.arrayBuffer();
    gltf = await new Promise((ok, ko) => loader.parse(buf, '', ok, ko));
  } catch (e) {
    add('bad', 'Lecture du GLB impossible', 'Le fichier est incomplet ou corrompu : le ré-exporter depuis le logiciel 3D.');
    return fail('Fichier refusé : lecture impossible (' + (e && e.message ? e.message : 'erreur') + ').');
  }

  /* 3. Maillage et formes de clé */
  const meshes = [], morphs = new Set(); let tris = 0;
  gltf.scene.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    meshes.push(o);
    const g = o.geometry;
    tris += Math.floor((g.index ? g.index.count : (g.attributes.position ? g.attributes.position.count : 0)) / 3);
    if (o.morphTargetDictionary) Object.keys(o.morphTargetDictionary).forEach(n => morphs.add(n));
  });
  if (meshes.length) add('ok', 'Maillage présent (' + meshes.length + ' objet' + (meshes.length > 1 ? 's' : '') + ')');
  else add('bad', 'Aucun maillage', 'Vérifier que l’objet de la tête est visible et inclus dans l’export (pas seulement une collection vide ou un squelette).');
  if (morphs.has('jawOpen')) add('ok', 'Forme jawOpen (mâchoire)');
  else add('bad', 'Forme jawOpen absente', 'Dans Blender : Object Data › Shape Keys, créer une forme nommée exactement jawOpen (bouche ouverte), puis ré-exporter.');
  if (morphs.has('vowel_AA')) add('ok', 'Forme vowel_AA (voyelle « a »)');
  else add('bad', 'Forme vowel_AA absente', 'Créer une forme nommée exactement vowel_AA (bouche ouverte en « a ») dans les Shape Keys, puis ré-exporter.');

  /* 4. Nombre de polygones */
  if (tris && tris < AVT.trisMin) add('warn', 'Très peu de triangles (' + tris + ')', 'Une tête trop simple ne suit pas bien les mouvements de la bouche : prévoir quelques milliers de triangles.');
  else if (tris > AVT.trisWarn) add('warn', 'Maillage lourd (' + tris.toLocaleString('fr-FR') + ' triangles)', 'Réduire les polygones (Decimate ou Remesh) pour garder la page fluide : environ 100 000 triangles au plus.');
  else if (tris) add('ok', 'Polygones : ' + tris.toLocaleString('fr-FR') + ' triangles');

  /* 5. Échelle : hauteur en mètres */
  const size = new THREE.Box3().setFromObject(gltf.scene).getSize(new THREE.Vector3());
  const h = size.y;
  const hTxt = h.toFixed(2).replace('.', ',') + ' m';
  if (h >= AVT.hMin && h <= AVT.hMax) add('ok', 'Échelle en mètres : hauteur ' + hTxt);
  else add('bad', 'Hauteur ' + hTxt + ' (attendu 0,15 à 0,45 m)', 'Une tête fait environ 0,2 à 0,4 m. Dans Blender, appliquer l’échelle (Ctrl+A › Scale) et vérifier les dimensions en mètres avant l’export.');

  /* 6. Orientation : tête debout, axe vertical en Y */
  if (size.y >= size.x) add('ok', 'Tête debout : axe vertical Y');
  else add('bad', 'Tête couchée ou mauvais axe vertical', 'Dans Blender, redresser la tête pour qu’elle soit debout, puis exporter avec « +Y Up ».');

  /* 7. Face vers +Z : pas vérifiable par le code */
  add('nd', 'Face vers +Z : à vérifier à l’œil', 'Non vérifiable automatiquement. Après chargement, la tête doit regarder vers la caméra ; sinon la tourner de 180° dans le logiciel 3D.');

  /* 8. Textures : facultatives */
  const nTex = (gltf.parser && gltf.parser.json && gltf.parser.json.textures) ? gltf.parser.json.textures.length : 0;
  if (nTex) add('ok', 'Textures : ' + nTex);
  else add('nd', 'Aucune texture (facultatif)', 'La tête sera unie. Ajouter une texture de peau (PNG ou JPEG, 1024 px au plus) pour un rendu plus réaliste.');

  const blocking = rows.some(r => r.s === 'bad');
  avtShow(rows, blocking ? 'points à corriger avant export.' : 'fichier conforme aux points vérifiés.', blocking ? 'err' : 'ok');
  return true;
}
