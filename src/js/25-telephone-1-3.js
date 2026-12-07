/* ===================== NEXUS 1.3 : écran de téléphone (640 px et moins) =====================
   Mise en page seulement : menu ☰, cadres repliables, barre d'actions (principales + ⋯), puce CPU/GPU.
   Aucun calcul, aucune mesure, aucun export n'est touché. Au-dessus de 640 px, rien de visible ne change. */
var MOBILE_MQ = window.matchMedia('(max-width:640px)');
function isMobile() { return MOBILE_MQ.matches; }
function mobMenu(open) {
  const b = document.getElementById('btnMenu'); if (!b) return;
  const on = open === undefined ? !document.body.classList.contains('menuOpen') : !!open;
  document.body.classList.toggle('menuOpen', on); b.setAttribute('aria-expanded', String(on));
}
function mobFold(box, fold) {
  const f = box.querySelector(':scope>.fold'); if (!f) return;
  box.classList.toggle('folded', fold); f.textContent = fold ? '▸' : '▾'; f.setAttribute('aria-expanded', String(!fold));
}
// Puce de l'en-tête (mêmes couleurs que la carte de calcul depuis le correctif 1.1 : GPU magenta, CPU cyan, repli ambre) : backend réellement utilisé par la session (ou choisi pour le prochain chargement)
function mobDev() {
  const c = document.getElementById('devChip'), box = document.getElementById('cpuBox'); if (!c || !box) return;
  const used = S.device?.used, soft = !!S.device?.adapter?.fallback;
  const d = S.loaded ? (used === 'webgpu' ? (soft ? 'gpusoft' : 'gpu') : S.device?.fallback ? 'fallback' : 'cpu') : (document.getElementById('devSel')?.value === 'webgpu' ? 'prefgpu' : 'prefcpu');
  const M = {
    cpu: ['▦ CPU', 'Calcul du LLM sur le processeur (CPU, WASM, ' + thrText() + ')'],
    gpu: ['◆ GPU', 'Calcul du LLM sur GPU (WebGPU)'],
    gpusoft: ['◆ GPU · logiciel', 'Calcul sur un adaptateur WebGPU logiciel (émulé par le processeur) : sans valeur pour juger un vrai GPU'],
    fallback: ['▦ CPU · repli', 'GPU demandé mais indisponible : calcul sur CPU'],
    prefcpu: ['○ CPU', 'Aucun modèle chargé : backend choisi pour le prochain chargement'],
    prefgpu: ['○ GPU', 'Aucun modèle chargé : backend choisi pour le prochain chargement'],
  };
  if (c.dataset.dev === d) return;
  c.dataset.dev = d; box.dataset.dev = d; c.textContent = M[d][0]; c.title = M[d][1];
}
(function mobileInit() {
  // ☰ : contrat, comprendre, paramètres, à propos et badge du moteur passent dans un panneau qui se replie
  const hdr = document.querySelector('header');
  hdr.insertAdjacentHTML('beforeend', '<span id="devChip" role="status"></span><button id="btnMenu" aria-expanded="false" title="Afficher ou masquer le menu (contrat, guide, paramètres, à propos)">☰</button>');
  document.getElementById('btnMenu').onclick = e => { e.stopPropagation(); mobMenu(); };
  hdr.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.id === 'btnMenu' || !isMobile()) return;
    mobMenu(false);
    if (b.closest('#modes')) { window.scrollTo(0, 0); b.scrollIntoView({block: 'nearest', inline: 'center'}); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('menuOpen')) mobMenu(false); });
  // cadres repliables (▾ / ▸) ; le clic ne descend pas jusqu'au cadre (STOCKAGE ouvre le gestionnaire au clic)
  for (const box of document.querySelectorAll('main section.box')) {
    const f = document.createElement('button'); f.className = 'fold'; f.type = 'button'; f.textContent = '▾';
    f.title = 'Replier ou déplier ce cadre'; f.setAttribute('aria-expanded', 'true');
    f.onclick = e => { e.stopPropagation(); mobFold(box, !box.classList.contains('folded')); };
    box.appendChild(f);
  }
  // barres d'actions : ▶ et ■ restent visibles, les autres boutons passent derrière ⋯ (s'il y en a au moins deux)
  for (const bar of document.querySelectorAll('main>.bar')) {
    const sec = [...bar.querySelectorAll(':scope>button')].filter(b => !b.classList.contains('go') && !/stop/i.test(b.id));
    if (sec.length < 2) continue;
    sec.forEach(b => b.classList.add('sec'));
    const m = document.createElement('button'); m.className = 'more'; m.type = 'button'; m.textContent = '⋯';
    m.title = 'Autres actions de cette vue'; m.setAttribute('aria-expanded', 'false');
    m.onclick = () => { const on = !bar.classList.contains('open'); bar.classList.toggle('open', on); m.setAttribute('aria-expanded', String(on)); };
    bar.appendChild(m);
    // une action choisie referme la liste
    sec.forEach(b => b.addEventListener('click', () => { if (isMobile()) { bar.classList.remove('open'); m.setAttribute('aria-expanded', 'false'); } }));
  }
  // synoptique des circuits : sur téléphone, il garde l'échelle 1 et défile dans son cadre (la page, elle, ne défile pas en largeur)
  const cs = document.getElementById('cSvg'); if (cs) { const w = document.createElement('div'); w.id = 'cSvgWrap'; cs.before(w); w.appendChild(cs); }
  // exercices : l'exercice choisi dans la liste s'affiche ; on amène sa consigne à l'écran
  document.getElementById('exList')?.addEventListener('click', e => { if (isMobile() && e.target.closest('.exItem')) setTimeout(() => document.getElementById('exCard')?.scrollIntoView({block: 'start'}), 50); });
  const leave = () => { if (!isMobile()) mobMenu(false); };
  if (MOBILE_MQ.addEventListener) MOBILE_MQ.addEventListener('change', leave);
  mobDev();
})();

/* V3.4 : barre d'actions d'Inférence en bas de la colonne principale.
   Bureau (> 640 px) : la barre sort de la zone qui défile et se place juste sous elle, au-dessus du pied de page.
   Téléphone : elle revient à la fin de la colonne, dans le flux. Mêmes boutons, mêmes identifiants. */
(() => { const v = document.getElementById('viewInfer'), bar = v && v.querySelector(':scope>.bar'); if (!bar) return;
  const mq = matchMedia('(max-width:640px)');
  const put = () => { if (mq.matches) { if (bar.parentNode !== v) { v.appendChild(bar); bar.classList.remove('infbar'); } }
    else if (bar.previousElementSibling !== v) { v.after(bar); bar.classList.add('infbar'); } };
  put(); if (mq.addEventListener) mq.addEventListener('change', put); })();
