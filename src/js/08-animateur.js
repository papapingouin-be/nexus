/* =====================================================================
   ANIMATEUR — file ordonnée de scènes. Une scène par événement réel.
   Si le moteur va plus vite que le rythme visuel, les pas decode en attente sont
   regroupés en une scène « agrégée » (compteurs exacts), jamais réordonnés ni inventés.
   Tout est annulé à l'arrêt, au changement de vue ou de session.
   ===================================================================== */
const sleep = ms => new Promise(r => setTimeout(r, ms));
const Anim = {
  q: [], busy: false, epoch: 0, aggregated: 0, replaying: null, played: 0, tokPlayed: 0, flyLog: [],
  push(ev) { if (this.replaying !== null) return; this.q.push(ev); this.compact(); this.pump(); },
  reset() { this.q = []; this.busy = false; this.epoch++; this.aggregated = 0; this.replaying = null; this.played = 0; this.tokPlayed = 0; animState(); },
  pump() {
    if (this.busy || !this.q.length) return;
    if (!gen.anim || S.view !== 'infer') { this.q = []; return; }
    this.compact();
    const ev = this.q.shift(); this.busy = true; const e = this.epoch;
    playEvent(ev, this.replaying !== null ? 2.6 : 1).catch(() => {}).then(() => {
      if (e !== this.epoch) return;
      this.busy = false; this.played++;
      if (!this.q.length && this.replaying !== null) endReplay(); else this.pump();
    });
  },
  compact() {
    if (this.replaying !== null) return;
    const toks = []; this.q.forEach((e, i) => { if (e.kind === 'token') toks.push(i); });
    if (toks.length < 2) return;
    let end = toks.at(-2); while (end + 1 < this.q.length && (this.q[end + 1].kind === 'frag' || this.q[end + 1].kind === 'nofrag')) end++;
    const grp = this.q.splice(0, end + 1), keep = [], agg = {kind: 'agg', steps: 0, ids: [], text: '', past: null, n: 0};
    for (const e of grp) {
      if (e.kind === 'agg') { agg.steps += e.steps; agg.ids.push(...e.ids); agg.text += e.text; agg.past ??= e.past; agg.n += e.n; continue; }
      if (e.step === 0 || ['submit', 'templated', 'prompt', 'end'].includes(e.kind)) { keep.push(e); continue; }
      if (e.kind === 'pass') { agg.past ??= e.past; agg.n += e.n; }
      if (e.kind === 'token') { agg.steps++; agg.ids.push(e.id); }
      if (e.kind === 'frag') agg.text += e.text;
    }
    this.q.unshift(...keep, ...(agg.steps ? [agg] : []));
  },
};
function animState() {
  const el = $('animState'); if (!el) return;
  if (!gen.anim) { el.textContent = 'animations désactivées'; el.className = ''; return; }
  if (Anim.replaying !== null) { el.textContent = '↻ RELECTURE du pas ' + (Anim.replaying + 1) + ' · événements enregistrés, moteur inactif'; el.className = 'replay'; return; }
  el.className = Anim.aggregated ? 'agg' : '';
  el.textContent = Anim.aggregated ? 'animation : ' + Anim.aggregated + ' pas regroupés (moteur plus rapide que l\'œil) · compteurs exacts' : 'animation : suit les événements réels';
  el.title = 'Les paquets rejouent, dans l\'ordre, les événements réellement reçus du worker. Leur durée est fixe et ne mesure rien.';
}
function hit(id, cls = 'hit') { const e = $(id); if (!e) return; e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); setTimeout(() => e.classList.remove(cls), 700); }
async function playEvent(ev, k) {
  const ep = Anim.epoch, W = ms => sleep(ms * k).then(() => { if (ep !== Anim.epoch) throw 0; });
  const dest = id => R?.svg && (id === 'decBar' || id === 'output') ? 'svgPanel' : id;
  const F = (txt, a, b, kind, ms) => { if (dest(a) !== dest(b)) fly(txt, dest(a), dest(b), kind, ms * k); };
  const P = S.params, L = S.arch?.layers ?? '?', Dm = S.arch?.hidden ?? '?', V = S.arch?.vocab ? fmt(S.arch.vocab, 0) : '?';   // 4.52 : tailles lues dans config.json
  switch (ev.kind) {
    case 'submit': F(ev.text + (ev.chars > 40 ? '…' : ''), 'prompt', 'asmBox', 'io', 600); return W(600);
    case 'templated':
      F('Messages mis en forme', 'asmBox', 'tokBar', 'io', 400);
      $('tokNote').textContent = ev.count == null ? 'Tokenisation interne au moteur' : 'Gabarit appliqué · ' + ev.count + ' tokens';
      return W(400);
    case 'prompt': {                           // les morceaux apparaissent dans l'ordre réel du découpage
      litLink('lkPrompt');
      const n = R.promptIds.length, stepN = Math.max(1, Math.ceil(n / 24));
      for (let i = stepN; i < n + stepN; i += stepN) {
        const j = Math.min(i, n), from = Math.max(0, j - 10);
        $('tokStrip').innerHTML = R.promptIds.slice(from, j).map((id, x) => { const q = from + x; return '<span class="chip ' + (R.promptSpecial[q] ? 'sp' : 'ctx') + '">' + esc(showPiece(R.promptPieces[q])) + '<small>' + id + '</small></span>'; }).join('');
        await W(Math.min(40, 900 / Math.max(1, n / stepN)));
      }
      renderTokens();
      litLink('lkTok'); F(ev.n + ' IDs', 'tokBar', 'cellCtx', 'ctx', 650); return W(650);
    }
    case 'pass': {
      if (Anim.replaying !== null) renderPass({phase: ev.phase, n: ev.n, past: ev.past}, ev.step);
      const pre = ev.phase === 'prefill', id = R.outIds[ev.step - 1];
      litLink('lkCtx'); F(pre ? ev.n + ' IDs · pos. 0…' + (ev.n - 1) : 'ID ' + id + ' · pos. ' + ev.past, 'cellCtx', 'stIn', 'ctx', 550); await W(550); hit('stIn', 'live'); pulse('lnIn');
      F('table W_emb · ' + ev.n + ' × d=' + Dm, 'cellW', 'stEmb', 'weight', 450); await W(450); hit('wbEmb'); hit('stEmb', 'live');   // 4.52 : lignes lues × dimension
      pulse('lnEmb'); sweepLayers(900 * k);
      F('attention · ×' + L + ' couches', 'cellW', 'att', 'weight', 450);
      const previous = R.steps[ev.step - 1]?.pass?.kv;
      if (!pre && previous) F('K/V · ' + ev.past + ' positions', previous.loc === 'gpu' ? 'gpuCache' : 'cellKV', 'att', 'kv', 450);
      await W(450); hit('wbAtt');
      F('W_mlp ×' + L, 'cellW', 'mlp', 'weight', 450); await W(450); hit('wbMlp');
      pulse('lnBlk'); F(P?.tie ? 'tête = W_emb (partagée) · V=' + V : 'tête · V=' + V + ' × d=' + Dm, 'cellW', 'stHead', 'weight', 400); await W(400); hit('wbHead'); hit('stHead', 'live');
      return;
    }
    case 'passEnd':
      if (ev.kvLoc) F('K/V · ' + ev.kvPos + ' positions', 'att', ev.kvLoc === 'gpu' ? 'gpuCache' : 'cellKV', 'kv', 450);
      return W(30);
    case 'select': pulse('lnHead'); F(fmt(ev.V, 0) + ' logits → choix', 'stHead', 'stSel', 'data', 400); await W(400); hit('stSel'); if (Anim.replaying !== null) renderStep(R.steps[ev.step]); return W(150);
    case 'token':
      if (Anim.replaying === null) Anim.tokPlayed++;
      if (ev.id == null || ev.id < 0) return; // WebLLM peut ne livrer que du texte.
      pulse('lnSel'); F('ID ' + ev.id + ' choisi', 'stSel', 'stOut', 'next', 350); await W(350); hit('stOut', 'flash');
      if (ev.eos) { F('EOS ' + ev.id, 'stOut', 'decBar', 'next', 500); return W(500); }
      pulse('wireLoop'); F('ID ' + ev.id + ' → contexte', 'stOut', 'cellCtx', 'next', 500); F('ID ' + ev.id, 'stOut', 'decBar', 'next', 500); return W(500);
    case 'frag': F(showPiece(ev.text).slice(0, 20), 'decBar', 'output', 'out', 400); return W(400);
    case 'nofrag': hit('decBar'); return W(150);
    case 'agg': {
      Anim.aggregated += ev.steps; animState();
      if (ev.ids.every(id => id >= 0)) {
        F(ev.steps + ' pas · IDs ' + ev.ids.slice(-4).join(' '), 'stOut', 'cellCtx', 'next', 600);
        F(ev.steps + ' pas', 'stOut', 'decBar', 'next', 600);
      }
      if (ev.n && R.kv) F('K/V +' + ev.n, 'att', R.kv.loc === 'gpu' ? 'gpuCache' : 'cellKV', 'kv', 600);
      if (ev.n) F('Poids · passages groupés', 'cellW', 'stBlk', 'weight', 600);
      if (ev.text) F(showPiece(ev.text).slice(-20), 'decBar', 'output', 'out', 600);
      if (ev.n) sweepLayers(600 * k);
      return W(650);
    }
    case 'end': {
      const label = {EOS: 'FIN · EOS choisi par le modèle', limite: 'FIN · limite de tokens', 'arrêt': 'FIN · arrêt demandé', refus: 'DEMANDE REFUSÉE'}[ev.reason] || 'FIN';
      $('stOut').setAttribute('data-end', label); $('loopline').classList.add('stopped'); return W(50);
    }
  }
}

/* ----- Relecture d'un pas enregistré (visuelle uniquement : le moteur ne rejoue rien) ----- */
function replayStep(i) {
  if (isBusy() || !R || !R.steps[i]) return;
  if ($('modal').open) $('modal').close();
  const pre = ['submit', 'templated', 'prompt'];
  const evs = R.trace.filter(e => e.step === i && !pre.includes(e.kind) && e.kind !== 'end' || (i === 0 && pre.includes(e.kind)));
  if (!evs.length) return;
  const wasAnim = gen.anim; gen.anim = true;
  cancelFlow(); Anim.replaying = i; Anim.restoreAnim = wasAnim; animState();
  $('stOut').removeAttribute('data-end'); $('loopline').classList.remove('stopped');
  hint('Relecture du pas ' + (i + 1) + ' à vitesse réduite, à partir des événements enregistrés. Le moteur ne recalcule rien.');
  Anim.q = evs.slice(); Anim.pump();
}
function endReplay() {
  const i = Anim.replaying; Anim.replaying = null; gen.anim = Anim.restoreAnim ?? gen.anim;
  ['stIn', 'stEmb', 'stBlk', 'stHead'].forEach(id => $(id).classList.remove('live'));
  if (R && R.steps.length) renderStep(R.steps.at(-1));
  if (R && R.end) { const e = R.trace.filter(x => x.kind === 'end').at(-1); if (e) playEvent(e, 1).catch(() => {}); }
  hint('Relecture du pas ' + (i + 1) + ' terminée. Les zones affichent de nouveau le dernier pas.');
  animState();
}
function openEvents() {
  if (!R || !R.trace.length) return popup('Événements', '<p>Aucun événement : lancer une génération.</p>');
  const rows = R.trace.slice(-400).map(e => '<tr><td>' + fmt(e.t, 1) + '</td><td>' + (e.kind === 'submit' || e.kind === 'templated' || e.kind === 'prompt' ? '—' : e.step + 1) + '</td><td class="tr-k">' + esc(EV_LABEL[e.kind] || e.kind) + '</td><td>' + esc(evDetail(e)) + '</td></tr>').join('');
  const steps = R.steps.map((s, i) => '<button data-replay="' + i + '" ' + (isBusy() ? 'disabled' : '') + ' title="' + esc(showPiece(s.piece)) + '">' + (i + 1) + (i === 0 ? ' · prefill' : '') + '</button>').join(' ');
  popup('Événements réels de la dernière génération', '<p>Chaque ligne est un message reçu du worker ' + T.obs + ', horodaté depuis le clic ▶. Les paquets animés rejouent exactement cette suite. Ordre d\'un pas : début de passage → fin de passage → sélection → ID choisi → fragment décodé.</p>' +
    '<h4>Relecture d\'un pas (lente, visuelle)</h4><p class="muted">Rejoue les événements enregistrés d\'un pas. Ce n\'est pas une pause du moteur : rien n\'est recalculé.</p><div style="display:flex;flex-wrap:wrap;gap:4px;max-height:14vh;overflow:auto">' + steps + '</div>' +
    '<h4>Journal (' + R.trace.length + ' événements' + (R.trace.length > 400 ? ', 400 derniers affichés' : '') + ')</h4><table><tr><th>t (ms)</th><th>pas</th><th>événement</th><th>charge utile</th></tr>' + rows + '</table>');
  document.querySelectorAll('[data-replay]').forEach(b => b.onclick = () => replayStep(Number(b.dataset.replay)));
}


