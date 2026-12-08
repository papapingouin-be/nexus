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

/* 4.74 : zone SORTIE Image · Vectorielle, toujours découpée en deux : code à gauche, rendu à droite.
   Son état (SVG_STATE) survit aux rendus : visible dès le choix du mode, même sans session. */
const SVG_STATE = {kind: null, data: ''};   // kind : null (vide) · 'svg' (code valide) · 'raw' (réponse sans SVG)
function svgDraw() {
  const host = document.getElementById('output'); if (!host) return;
  let box = document.getElementById('svgOut');
  if (OUT.mode !== 'image' || OUT.sub !== 'vectorielle') { if (box) box.remove(); return; }
  if (!box) { box = document.createElement('div'); box.id = 'svgOut'; host.after(box); }
  box.innerHTML = '';
  box.style.cssText = 'display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;margin-top:6px';
  const left = document.createElement('div'), right = document.createElement('div');
  const lab = document.createElement('small'), pre = document.createElement('pre'), code = document.createElement('code');
  pre.style.cssText = 'max-height:260px;overflow:auto;margin:2px 0 0;font-size:11px;white-space:pre-wrap';
  pre.appendChild(code); left.append(lab, pre);
  if (SVG_STATE.kind === 'svg') {
    const size = new TextEncoder().encode(SVG_STATE.data).length;
    lab.textContent = 'Code SVG · ' + SVG_STATE.data.length + ' caractères';
    code.textContent = SVG_STATE.data;
    const fig = document.createElement('figure'); fig.style.margin = '0';
    const img = document.createElement('img'); img.alt = 'Rendu SVG';
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(SVG_STATE.data);
    img.style.cssText = 'max-width:100%;max-height:260px;background:#fff;border-radius:3px';
    const info = document.createElement('small'); info.style.display = 'block'; info.textContent = 'sortie.svg · ' + size + ' octets · SVG vectoriel';
    const dl = document.createElement('a'); dl.href = URL.createObjectURL(new Blob([SVG_STATE.data], {type: 'image/svg+xml'})); dl.download = 'sortie.svg'; dl.textContent = '⬇ Télécharger le SVG';
    fig.append(img, info, dl); right.append(fig);
  } else if (SVG_STATE.kind === 'raw') {
    lab.textContent = 'Code reçu du modèle · ' + SVG_STATE.data.length + ' caractères';
    code.textContent = SVG_STATE.data || '(vide)';
    const msg = document.createElement('small'); msg.textContent = 'Rendu impossible : aucun bloc svg dans la réponse. Le modèle a répondu sans SVG.';
    right.append(msg);
  } else {
    lab.textContent = 'Code SVG · aucun';
    code.textContent = '(le code SVG de la réponse apparaîtra ici)';
    const msg = document.createElement('small'); msg.textContent = 'Rendu · en attente d\'une réponse du modèle (▶ Générer).';
    right.append(msg);
  }
  box.append(left, right);
}
function svgRender(clean) { SVG_STATE.kind = 'svg'; SVG_STATE.data = clean; svgDraw(); }
function svgRenderRaw(text) { SVG_STATE.kind = 'raw'; SVG_STATE.data = text; svgDraw(); }
/* Réponse du modèle en mode SORTIE Image · Vectorielle : le bloc svg est extrait et affiché. Sinon, le texte reçu reste visible à gauche. */
function svgAuto() {
  if (OUT.mode !== 'image' || OUT.sub !== 'vectorielle') return;
  const text = (R && R.text) || '';
  const m = text.match(/<svg[\s\S]*<\/svg>/i);
  if (!m) { svgRenderRaw(text); return svgInfo('Pas de SVG dans la réponse du modèle : le texte reçu n\'est pas une image.', 'err'); }
  try { svgRender(svgSanitize(m[0])); svgInfo('SVG généré et affiché.'); }
  catch (e) { svgRenderRaw(text); svgInfo('SVG refusé : ' + e.message, 'err'); }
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
