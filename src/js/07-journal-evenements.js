/* =====================================================================
   JOURNAL D'ÉVÉNEMENTS (0.32) — chaque message réel du worker devient un événement
   horodaté, numéroté par pas. Les animations ne lisent QUE ce journal : même ordre,
   mêmes charges utiles (IDs, positions, octets K/V, fragments).
   ===================================================================== */
const EV_LABEL = {submit: 'Soumission du texte', templated: 'Gabarit appliqué', prompt: 'IDs du prompt (tenseur input_ids)', pass: 'Début de passage',
  passEnd: 'Fin de passage', select: 'Sélection', token: 'ID choisi', frag: 'Fragment décodé', nofrag: 'Aucun caractère décodé', end: 'Fin de génération'};
function trace(kind, data = {}) {
  if (!R) return;
  const ev = {kind, t: performance.now() - R.t0, step: R.steps.length, ...data};
  R.trace.push(ev); if (R.trace.length > 8000) R.trace.splice(0, R.trace.length - 8000);
  Anim.push(ev);
}
function evDetail(e) {
  switch (e.kind) {
    case 'submit': return e.chars + ' caractères';
    case 'templated': return e.count + ' tokens après gabarit';
    case 'prompt': return e.n + ' IDs';
    case 'pass': return e.phase + ' · ' + e.n + ' position(s) nouvelle(s) · ' + e.past + ' en cache';
    case 'passEnd': return fmt(e.ms, 1) + ' ms · logits [' + (e.logits || []).join(', ') + '] · K/V ' + bytes(e.kvBytes) + ' (' + e.kvPos + ' pos.)';
    case 'select': return 'ID ' + e.id + ' · p ' + pct(e.p) + ' · rang ' + e.rank + ' · noyau ' + fmt(e.nKeep, 0) + '/' + fmt(e.V, 0);
    case 'token': return e.id + ' « ' + showPiece(e.piece) + ' »' + (e.eos ? ' · EOS' : e.special ? ' · spécial' : '');
    case 'frag': return '« ' + showPiece(e.text) + ' »';
    case 'nofrag': return e.special ? 'token spécial' : e.held ? 'caractère incomplet, octets en attente' : '—';
    case 'end': return e.reason;
  }
  return '';
}

