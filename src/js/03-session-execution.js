/* =====================================================================
   ÉTAT DE SESSION ET D'EXÉCUTION
   ===================================================================== */
const S = {
  view: 'infer',
  phase: 'idle',              // idle | loading | ready | running | stopping | error
  loaded: null,               // id du pack en RAM
  arch: null,                 // résumé de config.json (lu par le worker)
  limit: null, eos: [],
  wasm: null, heap: null, wasmN: null, wHeap: null, wasmLoad: null, caps: null, io: null, raw: null, specialList: [], vocabTok: null,
  loadMarks: {}, runNo: 0, runs: [], sessionNo: 0,
  loadT0: 0, loadMs: null,
  history: [],                // messages conservés si l'option « historique » est active
};
const isBusy = () => S.phase === 'loading' || S.phase === 'running' || S.phase === 'stopping';
let R = null;                 // exécution courante (voir newRun)
function newRun(promptText) {
  return {prompt: promptText, t0: performance.now(), templ: null, promptIds: [], promptPieces: [], promptSpecial: [],
    outIds: [], outPieces: [], frags: [], text: '', steps: [], pass: null, kv: null, kvLast: null,
    prefill: null, tFirst: null, tLast: null, end: null, rate: [], trace: [],
    no: 0, tTempl: null, tEnd: null, itl: [], kvPeak: 0, kvLog: [],
    mem: {open: false, start: null, peak: null, end: null, samples: []}};
}

