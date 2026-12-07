/* =====================================================================
   NEXUS 4.38 · sortie image vectorielle (SVG). Pipeline séparé de la sortie matricielle (38-sortie-image.js).
   - Générateur : emplacement réservé (SVG_GEN). Aucun modèle n'est choisi : rien n'est généré ici.
   - Ce qui fonctionne aujourd'hui : prendre du code SVG fourni dans la zone de saisie, le valider, le nettoyer,
     afficher son rendu et son code. Aucun résultat n'est simulé.
   - Le rendu passe par <img src="data:image/svg+xml">, où le navigateur n'exécute ni script ni ressource externe.
   ===================================================================== */
const SVG_GEN = {slot: true, name: 'générateur SVG (modèle à choisir)'};
const SVG_MAX = 200000;
const SVG_NS = 'http://www.w3.org/2000/svg';

/* Valide puis nettoie un SVG. Lève une erreur si ce n'est pas un SVG exploitable. */
function svgSanitize(code) {
  if (code.length > SVG_MAX) throw Error('SVG trop long (' + code.length + ' caractères, limite ' + SVG_MAX + ')');
  const doc = new DOMParser().parseFromString(code, 'image/svg+xml');
  const err = doc.getElementsByTagName('parsererror')[0];
  if (err) throw Error('SVG invalide : ' + (err.textContent || '').split('\n')[0]);
  const root = doc.documentElement;
  if (!root || root.localName !== 'svg' || root.namespaceURI !== SVG_NS) throw Error('la racine doit être <svg>');
  const BAD = new Set(['script', 'foreignobject', 'iframe', 'object', 'embed', 'image', 'use', 'link', 'style']);
  for (const el of [...root.getElementsByTagName('*')]) {
    if (BAD.has(el.localName.toLowerCase())) { el.remove(); continue; }
    for (const a of [...el.attributes]) {
      const n = a.name.toLowerCase();
      if (n.startsWith('on')) el.removeAttribute(a.name);
      else if ((n === 'href' || n === 'xlink:href') && !a.value.trim().startsWith('#')) el.removeAttribute(a.name);
    }
  }
  return new XMLSerializer().serializeToString(root);
}

function svgInfo(text, cls = '') {
  const host = document.getElementById('output'); if (!host) return;
  let info = document.getElementById('svgInfo');
  if (!info) { info = document.createElement('div'); info.id = 'svgInfo'; host.after(info); }
  info.textContent = text; info.className = cls;
}

/* Affiche le rendu et le code d'un SVG validé. Une seule sortie à la fois. */
function svgRender(clean) {
  const host = document.getElementById('output'); if (!host) return;
  let box = document.getElementById('svgOut');
  if (!box) { box = document.createElement('div'); box.id = 'svgOut'; host.after(box); }
  box.innerHTML = '';
  const fig = document.createElement('figure');
  const img = document.createElement('img'); img.alt = 'Rendu SVG';
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(clean);
  const cap = document.createElement('figcaption');
  cap.textContent = 'Sortie VECTORIELLE (SVG) · rendu du code ci-dessous · ' + clean.length + ' caractères';
  const det = document.createElement('details'); det.open = true;
  const sum = document.createElement('summary'); sum.textContent = 'Code SVG';
  const pre = document.createElement('pre'); const code = document.createElement('code'); code.textContent = clean; pre.appendChild(code);
  det.append(sum, pre);
  fig.append(img, cap, det); box.appendChild(fig);
}

/* Action réelle : valide et affiche le SVG collé dans la zone de saisie. Ne génère rien. */
function svgShow() {
  const code = (document.getElementById('prompt').value || '').trim();
  if (!code) return svgInfo('Collez du code SVG dans la zone de saisie : il sera validé, nettoyé et affiché. Aucun générateur n\'est branché.', 'err');
  try {
    const clean = svgSanitize(code);
    svgRender(clean);
    svgInfo('SVG affiché (fourni dans la saisie, non généré).');
  } catch (e) { svgInfo('Affichage impossible : ' + e.message, 'err'); }
}

/* Entrée de la boîte SORTIE (mode Image / Vectorielle) : l'affichage est réel, la génération reste à brancher. */
function svgItem() {
  return '<button type="button" class="mod in" data-svg="show" title="Valider, nettoyer et afficher le SVG collé dans la zone de saisie (aucune génération)">◇ Afficher le SVG de la saisie</button>' +
    '<span class="mod in" title="Emplacement réservé : aucun générateur SVG n\'est choisi. Rien n\'est généré par cette voie.">○ ' + esc(SVG_GEN.name) + ' · non branché</span>';
}

document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-svg="show"]'); if (b) svgShow();
});
