// Aperçu sans robot : la page parle au vrai firmware (WebAssembly), qui conduit la voiture de RobotLab.
(() => {
  const attente = EspVirtuel({ print: () => {}, a0: t => signal(t) }).then(m => {
    const esp = new EspPont.Esp(m), v = new EspPont.Voiture(esp, RobotLab, { libre: true, limite: 1e9 });
    v.placer(3, false);
    window.NEXUS_VIRTUEL = { esp, voiture: v };
    demarrer(esp, v);
    return esp;
  });
  window.NEXUS_TRANSPORT = async (methode, url, corps) => (await attente).requete(methode, url, corps);

  let forme = 'sinus', cadre = 0, etalonne = false;
  const FORMES = {
    sinus: t => 512 + 220 * Math.sin(2 * Math.PI * 6 * t),
    rapide: t => 512 + 220 * Math.sin(2 * Math.PI * 27 * t),
    chocs: t => 512 + (t * 2 % 1 < .05 ? 440 * Math.sin(t * 500) : 0),
    calme: () => 512
  };
  const signal = ms => { const x = Math.sin(ms * 12.9898) * 43758.5453; return Math.round(Math.max(0, Math.min(1023, FORMES[forme](ms / 1000) + 14 * (x - Math.floor(x) - .5)))); };

  function demarrer(esp, v) {
    const p = document.createElement('aside');
    p.id = 'piste';
    p.innerHTML = '<div><b>ESP virtuel</b><span></span><button>Replacer</button><select aria-label="Signal sur A0"><option value="sinus">A0 : sinus 6 Hz</option><option value="rapide">A0 : sinus 27 Hz</option><option value="chocs">A0 : chocs</option><option value="calme">A0 : constant</option></select><button aria-label="Réduire">–</button></div><canvas></canvas>';
    const s = document.createElement('style');
    s.textContent = '#piste{position:fixed;right:14px;bottom:14px;z-index:7;background:#0b141ff2;border:1px solid #304558;border-radius:12px;width:min(400px,calc(100vw - 24px));padding:8px;box-shadow:0 12px 40px #000a}#piste div{display:flex;gap:8px;align-items:center;font-size:12px;margin-bottom:6px;flex-wrap:wrap}#piste div b{color:#eef6ff}#piste button,#piste select{background:#101e2b;border:1px solid #304558;border-radius:6px;padding:4px 8px;font-size:12px}#piste button:last-child{margin-left:auto}#piste canvas{height:auto;aspect-ratio:.891/.42;border-radius:6px}#piste.petit canvas,#piste.petit select{display:none}@media(max-width:760px){#piste{bottom:calc(72px + env(safe-area-inset-bottom));right:12px}main{padding-bottom:80px}}@media(min-width:761px){main{padding-bottom:250px}}';
    document.head.append(s); document.body.append(p);
    if (innerWidth < 761) p.classList.add('petit');
    const [replacer, reduire] = p.querySelectorAll('button'), choix = p.querySelector('select'), cv = p.querySelector('canvas');
    replacer.onclick = () => v.placer(1 + ++cadre, false);
    reduire.onclick = () => p.classList.toggle('petit');
    choix.onchange = () => { forme = choix.value; };
    let dernier = performance.now(), dette = 0;
    setInterval(() => {
      const t = performance.now();
      dette = Math.min(400, dette + t - dernier); dernier = t;
      while (dette >= 50) { dette -= 50; if (v.e.done) { v.e.done = false; } if (balaye()) continue; v.pas(); }
      dessiner(cv, v);
    }, 33);
    // Pendant un étalonnage, la main promène le robot de part et d'autre de la ligne.
    let k = 0;
    window.addEventListener('nexus-etat', x => { etalonne = x.detail.etal.cours; });
    function balaye() {
      if (!etalonne) return false;
      const l = x => Math.max(.06, Math.min(.94, .06 + .88 * (Math.abs(x) - .0045 + .006) / .012)), o = .035 * Math.sin(k++ * .12);
      esp.lumiere(l(o - .017), l(o + .017), 420, 7800); esp.avancer(50);
      return true;
    }
  }
  function dessiner(cv, v) {
    const w = cv.clientWidth, h = cv.clientHeight, r = Math.min(2, devicePixelRatio || 1);
    if (!w) return;
    if (cv.width !== Math.round(w * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
    const c = cv.getContext('2d'), T = RobotLab.track, e = v.e, q = w * r / T.width;
    c.setTransform(q, 0, 0, q, 0, 0);
    c.fillStyle = '#e9ebe6'; c.fillRect(0, 0, T.width, T.height);
    c.strokeStyle = '#15181b'; c.lineWidth = v.c.lineWidth; c.lineJoin = 'round';
    c.beginPath(); T.pts.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.closePath(); c.stroke();
    c.save(); c.translate(e.x, e.y); c.rotate(e.h);
    c.fillStyle = '#0b2f40dd'; c.fillRect(-.02, -.027, .15, .054);
    c.fillStyle = '#111';
    for (const y of [-.035, .035]) { c.fillRect(-.015, y - .006, .03, .012); c.save(); c.translate(v.c.wheelbase, y); c.rotate(e.angle); c.fillRect(-.012, -.005, .024, .01); c.restore(); }
    c.fillStyle = '#8f6ae8'; c.beginPath(); c.arc(v.c.wheelbase + v.c.sensorAhead, -v.c.sensorGap / 2, .006, 0, 7); c.fill();
    c.fillStyle = '#1aa3c4'; c.beginPath(); c.arc(v.c.wheelbase + v.c.sensorAhead, v.c.sensorGap / 2, .006, 0, 7); c.fill();
    c.restore();
  }
})();
