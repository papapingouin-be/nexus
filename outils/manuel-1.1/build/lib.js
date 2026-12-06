// Aides de mise en page du manuel NEXUS 1.1 (docx-js)
const fs = require('fs');
const path = require('path');
const D = require('docx');
const { Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType, ShadingType, BorderStyle,
  AlignmentType, HeadingLevel, PageBreak, VerticalAlign, TabStopType } = D;

const IMG = '/root/work/img/out';
const W = 9638; // largeur utile (A4, marges 2 cm) en DXA
const PX = 642; // même largeur en pixels (96 dpi)
const COL = { navy: '0F2433', teal: '0E7490', cyan: '0891B2', vio: '7C3AED', amb: 'B45309', amb2: 'F59E0B', pink: 'BE185D', grn: '047857', red: 'B91C1C', gray: '5A7380', light: 'F3F8FA', line: 'D5E3E9' };
const BADGE = {
  'OBS': ['047857', 'E3F5EE'], 'EST': ['B45309', 'FDF1DE'], 'ILL': ['7C3AED', 'EFE7FD'], 'N.D.': ['B91C1C', 'FBE4E4'],
  'MÉCANISME': ['0E7490', 'DDF1F6'], 'MODÈLE': ['7C3AED', 'EFE7FD'], 'MESURE': ['B45309', 'FDF1DE'],
  'VÉRIFIÉ': ['047857', 'E3F5EE'], 'NON VÉRIFIÉ': ['B91C1C', 'FBE4E4'], 'PARTIEL': ['B45309', 'FDF1DE'], 'À MESURER': ['B45309', 'FDF1DE'],
};
const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const NOB = { top: none, bottom: none, left: none, right: none };

// Texte enrichi : **gras**, *italique*, `code`, [OBS] [EST] [ILL] [N.D.] [MÉCANISME] [MODÈLE] [MESURE] [VÉRIFIÉ]…
function runs(text, base = {}) {
  const out = [];
  const re = /\*\*(.+?)\*\*|\*(.+?)\*|`(.+?)`|\[(OBS|EST|ILL|N\.D\.|MÉCANISME|MODÈLE|MESURE|VÉRIFIÉ|NON VÉRIFIÉ|PARTIEL|À MESURER)\]/g;
  let i = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > i) out.push(new TextRun({ text: text.slice(i, m.index), ...base }));
    if (m[1]) out.push(new TextRun({ text: m[1], ...base, bold: true }));
    else if (m[2]) out.push(new TextRun({ text: m[2], ...base, italics: true }));
    else if (m[3]) out.push(new TextRun({ text: m[3], ...base, font: 'Consolas', size: Math.round((base.size || 21) * 0.92), color: base.color || '0B4F63', shading: { type: ShadingType.CLEAR, fill: 'EAF2F5', color: 'auto' } }));
    else { const [c, f] = BADGE[m[4]]; out.push(new TextRun({ text: ' ' + m[4] + ' ', font: 'Consolas', bold: true, size: 15, color: c, shading: { type: ShadingType.CLEAR, fill: f, color: 'auto' } })); }
    i = re.lastIndex;
  }
  if (i < text.length) out.push(new TextRun({ text: text.slice(i), ...base }));
  return out;
}
const P = (text, o = {}) => new Paragraph({ children: runs(text, o.run || {}), spacing: { after: o.after ?? 120, before: o.before ?? 0, line: 288, lineRule: 'auto' }, alignment: o.align, keepNext: o.keepNext, indent: o.indent, style: o.style });
const lead = text => new Paragraph({ children: runs(text, { size: 25, color: '27424F' }), spacing: { after: 200, line: 300, lineRule: 'auto' } });
const small = (text, o = {}) => new Paragraph({ children: runs(text, { size: 17, color: COL.gray, ...(o.run || {}) }), spacing: { after: o.after ?? 120, before: o.before ?? 0 }, alignment: o.align, keepNext: o.keepNext });
const kicker = (text, color = COL.teal) => new Paragraph({ children: [new TextRun({ text: text.toUpperCase(), bold: true, size: 18, color, characterSpacing: 40 })], spacing: { after: 60 }, keepNext: true });
const H1 = text => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(text)] });
const H2 = text => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(text)] });
const H3 = text => new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(text)] });
const pb = () => new Paragraph({ children: [new PageBreak()] });
const rule = (color = COL.line) => new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 6, color, space: 1 } }, spacing: { after: 160 } });

let listN = 0;
const steps = (items) => { const inst = ++listN; const out = []; for (const it of items) {
  const [t, res] = Array.isArray(it) ? it : [it, null];
  out.push(new Paragraph({ numbering: { reference: 'steps', level: 0, instance: inst }, children: runs(t), spacing: { after: res ? 30 : 90, line: 288, lineRule: 'auto' } }));
  if (res) out.push(new Paragraph({ indent: { left: 567 }, children: [new TextRun({ text: '→ ', color: COL.teal, bold: true }), ...runs(res, { italics: true, color: '36596A' })], spacing: { after: 100 } }));
} return out; };
const bullets = (items, lvl = 0) => items.map(t => new Paragraph({ numbering: { reference: 'bul', level: lvl }, children: runs(t), spacing: { after: 70, line: 280, lineRule: 'auto' } }));

// Encadré : bordure gauche épaisse colorée, fond clair
const CALL = {
  objectifs: ['Ce que vous allez apprendre', COL.teal, 'EEF7FA'], retenir: ['À retenir', COL.vio, 'F4EFFD'], attention: ['Attention', COL.amb, 'FEF6E7'],
  verifie: ['Ce qui a été vérifié', COL.grn, 'ECF8F2'], nonverifie: ['Non vérifié sur SmolLM2 réel', COL.red, 'FCEEEE'], astuce: ['Astuce', COL.cyan, 'EAF7FB'],
  plus: ['Pour aller plus loin', COL.navy, 'F1F4F6'], predire: ['Prédisez avant de lancer', COL.pink, 'FCEFF5'], exemple: ['Exemple travaillé', COL.teal, 'F3F8FA'],
};
function callout(kind, body, title) {
  const [t, c, f] = CALL[kind];
  const kids = [new Paragraph({ children: [new TextRun({ text: (title || t).toUpperCase(), bold: true, size: 17, color: c, characterSpacing: 30 })], spacing: { after: 80 }, keepNext: true })];
  for (const b of body) {
    if (b instanceof Paragraph || b instanceof Table) kids.push(b);
    else if (Array.isArray(b)) kids.push(...bullets(b));
    else kids.push(P(b, { after: 80 }));
  }
  return [new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: [W], rows: [new TableRow({ cantSplit: false, children: [new TableCell({
    width: { size: W, type: WidthType.DXA }, shading: { type: ShadingType.CLEAR, fill: f, color: 'auto' },
    borders: { top: none, bottom: none, right: none, left: { style: BorderStyle.SINGLE, size: 36, color: c } },
    margins: { top: 140, bottom: 100, left: 260, right: 220 }, children: kids })] })] }), new Paragraph({ spacing: { after: 140 }, children: [] })];
}

// Tableau classique
function table(head, rows, widths, o = {}) {
  const tot = widths.reduce((a, b) => a + b, 0);
  const cell = (t, i, isHead, shade) => new TableCell({ width: { size: widths[i], type: WidthType.DXA }, verticalAlign: VerticalAlign.TOP,
    shading: { type: ShadingType.CLEAR, fill: isHead ? (o.headFill || COL.navy) : (shade ? 'F6FAFB' : 'FFFFFF'), color: 'auto' },
    borders: { top: none, left: none, right: none, bottom: { style: BorderStyle.SINGLE, size: 4, color: COL.line } },
    margins: { top: 70, bottom: 70, left: 110, right: 110 },
    children: String(t).split('\n').map(line => new Paragraph({ children: runs(line, isHead ? { bold: true, color: 'FFFFFF', size: 18 } : { size: o.size || 19 }), spacing: { after: 30 } })) });
  const trs = [];
  if (head) trs.push(new TableRow({ tableHeader: true, children: head.map((h, i) => cell(h, i, true)) }));
  rows.forEach((r, k) => trs.push(new TableRow({ cantSplit: true, children: r.map((t, i) => cell(t, i, false, k % 2 === 1)) })));
  return [new Table({ width: { size: tot, type: WidthType.DXA }, columnWidths: widths, rows: trs }), new Paragraph({ spacing: { after: 160 }, children: [] })];
}

// Figures numérotées
let figN = 0;
function imgSize(file) { const b = fs.readFileSync(file); // JPEG : lire SOF
  let i = 2; while (i < b.length) { if (b[i] !== 0xFF) { i++; continue; } const m = b[i + 1]; const len = b.readUInt16BE(i + 2); if (m >= 0xC0 && m <= 0xC3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + len; } return [16, 9]; }
function figure(file, title, desc, prov, o = {}) {
  const f = path.join(IMG, file); const [w, h] = imgSize(f); const width = o.width || PX; const height = Math.round(width * h / w);
  figN++;
  const out = [new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 80, after: 80, line: 240, lineRule: 'auto' }, children: [new ImageRun({ type: 'jpg', data: fs.readFileSync(f), transformation: { width, height }, altText: { title, description: title, name: file } })] }),
    new Paragraph({ keepNext: !!prov, spacing: { after: prov ? 20 : 200 }, children: [new TextRun({ text: `Figure ${figN} · `, bold: true, size: 18, color: COL.teal }), new TextRun({ text: title, bold: true, size: 18, color: COL.navy }), ...(desc ? [new TextRun({ text: ' — ', size: 18, color: COL.gray }), ...runs(desc, { size: 18, color: '3D5663' })] : [])] })];
  if (prov) out.push(new Paragraph({ spacing: { after: 220 }, children: runs(prov, { size: 15, color: '7A8F99', italics: true }) }));
  return out;
}
const PROV = {
  pack: 'Capture NEXUS 1.1, Chrome 1366×768, hors ligne. LLM = pack de test à poids aléatoires chargé sous les noms de SmolLM2 : le texte produit est illisible par construction et les valeurs affichées (2 couches, d = 64, vocabulaire 466, débits, durées) sont celles de ce pack sur la machine de recette, pas celles de SmolLM2.',
  packEnc: 'Capture NEXUS 1.1, Chrome 1366×768, hors ligne. Encodeur = all-MiniLM-L6-v2 réel (FP32). LLM éventuel = pack de test à poids aléatoires (texte illisible par construction).',
  vide: 'Capture NEXUS 1.1, Chrome 1366×768, hors ligne, sans modèle chargé.',
  gpu: 'Capture de la recette 1.1 (recette-1.1/shots110). Pack de test à poids aléatoires ; le « GPU » est l’adaptateur logiciel SwiftShader (WebGPU émulé sur le processeur) : ces chiffres ne disent rien d’un vrai GPU.',
  ill: 'Schéma ILL (illustratif) réalisé pour ce manuel : il explique un mécanisme, ce n’est pas une donnée du modèle.',
};

// Légende de capture annotée
function legend(items) {
  return table(null, items.map(([n, a, b]) => [`**${n}**`, `**${a}**`, b]), [600, 2600, 6438], { size: 18 });
}

// Fiche d'exercice
function exercise(ex) {
  const lab = 2100, val = W - lab;
  const head = new TableRow({ children: [new TableCell({ columnSpan: 2, width: { size: W, type: WidthType.DXA }, shading: { type: ShadingType.CLEAR, fill: COL.navy, color: 'auto' }, borders: NOB, margins: { top: 150, bottom: 150, left: 220, right: 220 },
    children: [new Paragraph({ keepNext: true, spacing: { after: 40 }, children: [new TextRun({ text: `EXERCICE ${ex.n} · ${ex.where}`, bold: true, size: 16, color: '7DD3E8', characterSpacing: 40 })] }),
      new Paragraph({ keepNext: true, spacing: { after: 60 }, children: [new TextRun({ text: ex.title, bold: true, size: 28, color: 'FFFFFF' })] }),
      new Paragraph({ keepNext: true, children: [...runs(`[${ex.kind}]`), new TextRun({ text: '   ' }), new TextRun({ text: ex.id, font: 'Consolas', size: 16, color: 'A9C7D3' }), new TextRun({ text: '   ·   ' + ex.meta, size: 16, color: 'A9C7D3' })] })] })] });
  const row = (l, v, fill, kn) => new TableRow({ cantSplit: false, children: [
    new TableCell({ width: { size: lab, type: WidthType.DXA }, shading: { type: ShadingType.CLEAR, fill: fill || 'EEF4F7', color: 'auto' }, borders: { top: none, left: none, right: none, bottom: { style: BorderStyle.SINGLE, size: 4, color: 'FFFFFF' } }, margins: { top: 100, bottom: 100, left: 180, right: 120 }, children: [new Paragraph({ keepNext: !!kn, children: [new TextRun({ text: l, bold: true, size: 17, color: COL.navy })] })] }),
    new TableCell({ width: { size: val, type: WidthType.DXA }, shading: { type: ShadingType.CLEAR, fill: 'FBFDFE', color: 'auto' }, borders: { top: none, left: none, right: none, bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E6EEF2' } }, margins: { top: 100, bottom: 100, left: 180, right: 160 },
      children: (Array.isArray(v) ? v : [v]).flatMap(x => x instanceof Paragraph ? [x] : Array.isArray(x) ? steps(x) : [P(x, { after: 60, run: { size: 20 }, keepNext: !!kn })]) })] });
  const rows = [head, row('Objectif', ex.obj, null, true), row('Dans NEXUS', [ex.how]), row('Votre prédiction', ex.pred, 'FCEFF5'), row('Résultat attendu', ex.exp), row('Critères vérifiés', ex.crit), row('Statut', ex.status, ex.statusFill), row('Question', ex.q), row('Corrigé indicatif', ex.a)];
  if (ex.tip) rows.push(row('Si ça ne marche pas', ex.tip));
  return [new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: [lab, val], rows }), new Paragraph({ spacing: { after: 200 }, children: [] })];
}

// Ouverture de chapitre
function chapter(n, level, title, promise, meta) {
  return [pb(), kicker(`Chapitre ${n} · ${level}`), H1(title), lead(promise),
    ...table(null, [meta.map(([a, b]) => `**${a}**\n${b}`)], meta.map(() => Math.floor(W / meta.length)), { size: 17 })];
}

module.exports = { D, P, lead, small, kicker, H1, H2, H3, pb, rule, steps, bullets, callout, table, figure, legend, exercise, chapter, runs, COL, W, PX, PROV, IMG, NOB, none };
