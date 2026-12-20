/* =====================================================================
   6.3 — FORMATS DE DOCUMENTS (Mes documents)
   Chaque fichier est lu selon son type, puis le texte suit la chaîne habituelle (normalisation, découpage,
   encodage, index RAG) :
   · CSV / TSV : une ligne par enregistrement, « colonne : valeur » (la structure reste lisible dans chaque passage) ;
   · DOCX, ODT, ODP, XLSX, ODS, PPTX : archive ZIP + XML, lue dans le navigateur (DecompressionStream, sans bibliothèque) ;
   · autre fichier : lu comme texte seulement s'il est UTF-8 sans octet nul ; sinon refusé avec la raison.
   Audio : non traité (pas de transcription reliée à Mes documents dans cette version).
   ===================================================================== */
const OFFICE_EXT = ['docx', 'odt', 'odp', 'xlsx', 'ods', 'pptx'];
const AUDIO_EXT = ['mp3', 'wav', 'ogg', 'oga', 'm4a', 'flac', 'opus', 'webm'];

/* ----- Archive ZIP (répertoire central, entrées « stored » ou « deflate ») ----- */
function zipList(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let e = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw Error('archive ZIP introuvable : fichier corrompu ou pas un document Office/OpenDocument');
  const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const out = [];
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw Error('répertoire ZIP invalide');
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true);
    const nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    out.push({name: new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl)), method, csize, usize, off});
    p += 46 + nl + xl + cl;
  }
  return out;
}
async function zipRead(u8, ent) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (dv.getUint32(ent.off, true) !== 0x04034b50) throw Error('entrée ZIP invalide : ' + ent.name);
  const start = ent.off + 30 + dv.getUint16(ent.off + 26, true) + dv.getUint16(ent.off + 28, true);
  const data = u8.subarray(start, start + ent.csize);
  if (ent.method === 0) return data;
  if (ent.method !== 8) throw Error('compression ZIP non prise en charge (méthode ' + ent.method + ') : ' + ent.name);
  if (typeof DecompressionStream !== 'function') throw Error('DecompressionStream indisponible : navigateur trop ancien pour lire ce format');
  const s = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

/* ----- XML : extraction de texte par expressions régulières (aucun DOMParser requis) ----- */
const xmlDecode = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, '\'')
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&amp;/g, '&');
const xmlInner = s => xmlDecode(s.replace(/<[^>]+>/g, ''));
const naturalKey = s => s.replace(/\d+/g, d => d.padStart(6, '0'));

/* Un fichier Office est lu entièrement dans le navigateur. Retourne {text, how, warn}. */
async function officeExtract(f, ext) {
  const u8 = new Uint8Array(await f.arrayBuffer());
  const list = zipList(u8), byName = new Map(list.map(e => [e.name, e]));
  const read = async n => { const e = byName.get(n); return e ? new TextDecoder().decode(await zipRead(u8, e)) : null; };
  const names = re => list.map(e => e.name).filter(n => re.test(n)).sort((a, b) => naturalKey(a) < naturalKey(b) ? -1 : 1);
  let text = '', how = '', parts = 0;
  if (ext === 'docx') {
    const x = await read('word/document.xml'); if (x == null) throw Error('word/document.xml absent : pas un DOCX valide');
    const paras = [];
    for (const m of x.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)) {
      const t = [...m[0].matchAll(/<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>/g)].map(k => k[0] === '<w:tab/>' ? '\t' : xmlDecode(k[1])).join('');
      if (t.trim()) paras.push(t);
    }
    text = paras.join('\n'); parts = paras.length; how = 'DOCX · ZIP + XML · ' + parts + ' paragraphe(s)';
  } else if (ext === 'odt' || ext === 'odp') {
    const x = await read('content.xml'); if (x == null) throw Error('content.xml absent : pas un document OpenDocument');
    const chunks = ext === 'odp' ? x.split(/<draw:page\b/).slice(1) : [x];
    const out = [];
    chunks.forEach((c, i) => {
      if (ext === 'odp') out.push('Diapositive ' + (i + 1));
      for (const m of c.matchAll(/<text:(p|h)\b[^>]*>([\s\S]*?)<\/text:\1>/g)) {
        const t = xmlDecode(m[2].replace(/<text:s(?: text:c="(\d+)")?\/>/g, (_, k) => ' '.repeat(+(k || 1))).replace(/<text:tab\/>/g, '\t').replace(/<[^>]+>/g, ''));
        if (t.trim()) { out.push(t); parts++; }
      }
    });
    text = out.join('\n'); how = (ext === 'odp' ? 'ODP' : 'ODT') + ' · ZIP + XML · ' + parts + ' paragraphe(s)';
  } else if (ext === 'ods') {
    const x = await read('content.xml'); if (x == null) throw Error('content.xml absent : pas un classeur OpenDocument');
    const out = [];
    for (const t of x.matchAll(/<table:table\b[^>]*?table:name="([^"]*)"[^>]*>([\s\S]*?)<\/table:table>/g)) {
      out.push('Feuille : ' + xmlDecode(t[1]));
      for (const r of t[2].matchAll(/<table:table-row\b[\s\S]*?<\/table:table-row>/g)) {
        const cells = [...r[0].matchAll(/<table:(?:table-cell|covered-table-cell)\b[^>]*?(?:\/>|>([\s\S]*?)<\/table:(?:table-cell|covered-table-cell)>)/g)]
          .map(c => (c[1] || '').match(/<text:p\b[^>]*>[\s\S]*?<\/text:p>/g)?.map(xmlInner).join(' ') || '');
        if (cells.some(v => v.trim())) { out.push(cells.join(' | ').replace(/( \| )+$/, '')); parts++; }
      }
    }
    text = out.join('\n'); how = 'ODS · ZIP + XML · ' + parts + ' ligne(s)';
  } else if (ext === 'xlsx') {
    const ss = [];
    const sx = await read('xl/sharedStrings.xml');
    if (sx) for (const m of sx.matchAll(/<si>([\s\S]*?)<\/si>/g)) ss.push(xmlInner(m[1]));
    const out = [];
    for (const n of names(/^xl\/worksheets\/sheet\d+\.xml$/)) {
      const x = await read(n), rows = new Map();
      for (const c of x.matchAll(/<c r="([A-Z]+)(\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const body = c[4] || '', tt = (c[3].match(/\bt="(\w+)"/) || [])[1];
        let v = '';
        if (tt === 's') v = ss[+((body.match(/<v>([^<]*)<\/v>/) || [])[1] || 0)] ?? '';
        else if (tt === 'inlineStr') v = xmlInner(body);
        else v = xmlDecode((body.match(/<v>([^<]*)<\/v>/) || [])[1] || '');
        if (v === '') continue;
        const r = +c[2]; if (!rows.has(r)) rows.set(r, []);
        rows.get(r).push(v);
      }
      out.push('Feuille : ' + n.split('/').pop().replace('.xml', ''));
      for (const [, vals] of [...rows].sort((a, b) => a[0] - b[0])) { out.push(vals.join(' | ')); parts++; }
    }
    text = out.join('\n'); how = 'XLSX · ZIP + XML · ' + parts + ' ligne(s) non vide(s)';
  } else if (ext === 'pptx') {
    const out = [];
    for (const n of names(/^ppt\/slides\/slide\d+\.xml$/)) {
      const x = await read(n);
      out.push('Diapositive ' + n.match(/slide(\d+)/)[1]);
      for (const m of x.matchAll(/<a:p>([\s\S]*?)<\/a:p>/g)) { const t = [...m[1].matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map(k => xmlDecode(k[1])).join(''); if (t.trim()) { out.push(t); parts++; } }
    }
    text = out.join('\n'); how = 'PPTX · ZIP + XML · ' + names(/^ppt\/slides\/slide\d+\.xml$/).length + ' diapositive(s)';
  } else throw Error('format Office non pris en charge : .' + ext);
  return {text, how, warn: parts ? null : 'aucun texte trouvé dans ce document'};
}

/* ----- CSV / TSV : une ligne par enregistrement, « colonne : valeur » ----- */
function csvParse(text, delim) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === delim) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows.filter(r => !(r.length === 1 && r[0].trim() === ''));
}
function csvDelim(text) {
  const first = text.split(/\r?\n/, 1)[0] || '', cnt = {',': 0, ';': 0, '\t': 0};
  for (const ch of first) if (ch in cnt) cnt[ch]++;
  const best = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
  return cnt[best] ? best : ',';
}
function csvToText(raw, delim) {
  const text = raw.replace(/^\uFEFF/, ''), d = delim || csvDelim(text);
  const rows = csvParse(text, d);
  if (rows.length < 2) return {text: rows.map(r => r.join(' ')).join('\n'), how: 'CSV · ' + rows.length + ' ligne(s) · pas d\'en-tête détecté', warn: 'une seule ligne : traitée comme texte'};
  const head = rows[0].map((h, i) => h.trim() || 'colonne ' + (i + 1));
  const ragged = rows.slice(1).filter(r => r.length !== head.length).length;
  const lines = rows.slice(1).map((r, i) => 'Ligne ' + (i + 1) + ' — ' + head.map((h, j) => [h, (r[j] ?? '').trim()]).filter(([, v]) => v !== '').map(([h, v]) => h + ' : ' + v).join(' ; '));
  return {
    text: lines.join('\n'),
    how: 'CSV · ' + (rows.length - 1) + ' ligne(s) · ' + head.length + ' colonne(s) · délimiteur « ' + (d === '\t' ? 'tabulation' : d) + ' »',
    warn: ragged ? ragged + ' ligne(s) n\'ont pas le même nombre de colonnes que l\'en-tête' : null
  };
}

/* ----- Texte détecté : pas d'octet nul dans le fichier et UTF-8 valide ----- */
function sniffText(u8) {
  for (let i = 0; i < u8.length; i++) if (u8[i] === 0) return false;
  try { new TextDecoder('utf-8', {fatal: true}).decode(u8); return true; } catch { return false; }
}
