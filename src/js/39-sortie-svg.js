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

/* 4.71 : carte SORTIE vectorielle en deux colonnes : code SVG à gauche, rendu avec nom, taille et téléchargement à droite. */
function svgRender(clean) {
  const host = document.getElementById('output'); if (!host) return;
  let box = document.getElementById('svgOut');
  if (!box) { box = document.createElement('div'); box.id = 'svgOut'; host.after(box); }
  box.innerHTML = '';
  box.style.cssText = 'display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;margin-top:6px';
  const size = new TextEncoder().encode(clean).length;
  const left = document.createElement('div');
  const lab = document.createElement('small'); lab.textContent = 'Code SVG · ' + clean.length + ' caractères';
  const pre = document.createElement('pre'); pre.style.cssText = 'max-height:260px;overflow:auto;margin:2px 0 0;font-size:11px;white-space:pre-wrap';
  const code = document.createElement('code'); code.textContent = clean; pre.appendChild(code);
  left.append(lab, pre);
  const right = document.createElement('figure'); right.style.margin = '0';
  const img = document.createElement('img'); img.alt = 'Rendu SVG';
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(clean);
  img.style.cssText = 'max-width:100%;max-height:260px;background:#fff;border-radius:3px';
  const info = document.createElement('small'); info.style.display = 'block'; info.textContent = 'sortie.svg · ' + size + ' octets · SVG vectoriel';
  const dl = document.createElement('a'); dl.href = URL.createObjectURL(new Blob([clean], {type: 'image/svg+xml'})); dl.download = 'sortie.svg'; dl.textContent = '⬇ Télécharger le SVG';
  right.append(img, info, dl);
  box.append(left, right);
}
/* 4.72 : même découpe sans SVG valide : à gauche la réponse reçue, à droite le motif de l'échec. */
function svgRenderRaw(text) {
  const host = document.getElementById('output'); if (!host) return;
  let box = document.getElementById('svgOut');
  if (!box) { box = document.createElement('div'); box.id = 'svgOut'; host.after(box); }
  box.innerHTML = '';
  box.style.cssText = 'display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;margin-top:6px';
  const left = document.createElement('div');
  const lab = document.createElement('small'); lab.textContent = 'Code reçu du modèle · ' + text.length + ' caractères';
  const pre = document.createElement('pre'); pre.style.cssText = 'max-height:260px;overflow:auto;margin:2px 0 0;font-size:11px;white-space:pre-wrap';
  const code = document.createElement('code'); code.textContent = text || '(vide)'; pre.appendChild(code);
  left.append(lab, pre);
  const right = document.createElement('div');
  const msg = document.createElement('small'); msg.textContent = 'Rendu impossible : aucun bloc svg ... /svg dans la réponse. Le modèle a répondu sans SVG.';
  right.append(msg);
  box.append(left, right);
}
/* 4.71 : réponse du modèle en mode SORTIE Image · Vectorielle : le bloc <svg> est extrait et affiché. Sinon, le texte est signalé. */
function svgAuto() {
  if (OUT.mode !== 'image' || OUT.sub !== 'vectorielle') return;
  const text = (R && R.text) || '';
  const m = text.match(/<svg[\s\S]*<\/svg>/i);
  if (!m) { svgRenderRaw(text); return svgInfo('Pas de SVG dans la réponse du modèle : le texte reçu n\'est pas une image.', 'err'); }
  try { svgRender(svgSanitize(m[0])); svgInfo('SVG généré et affiché.'); }
  catch (e) { svgInfo('SVG refusé : ' + e.message, 'err'); }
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
