// Extraction statique : fragments de texte du HTML (balisage + littéraux JS). Sortie JSON : [{t, src, ctx}]
const fs = require('fs'), acorn = require('acorn'), walk = require('acorn-walk');
const s = fs.readFileSync(process.argv[2], 'utf8');
const i = s.indexOf('<script>'), j = s.lastIndexOf('</script>');
const js = s.slice(i + 8, j), markup = s.slice(0, i) + s.slice(j);
const ent = t => t.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
const out = [];
const ATTR = /\b(title|placeholder|aria-label|data-end|alt)\s*=\s*("([^"]*)"|'([^']*)')/g;
// fragments d'une chaîne qui peut contenir du HTML ; kind = 'text' | attr
function pieces(str, src, ctx) {
  const hasTag = /<\/?[a-z][^>]*>/i.test(str) || /^[^<]*>|<[a-z][^>]*$/i.test(str);
  let body = str;
  if (hasTag) {
    for (const m of str.matchAll(ATTR)) { const v = ent(m[3] ?? m[4] ?? ''); if (/\p{L}/u.test(v)) out.push({ t: v, src, ctx, a: m[1] }); }
    // retirer balises (y compris début/fin tronqués)
    body = str.replace(/<[^<>]*>/g, '\u0001').replace(/^[^<]*>/, m => /=|class|style/.test(m) ? '\u0001' : m).replace(/<[a-z\/][^>]*$/i, '\u0001');
  }
  for (const p of body.split('\u0001')) { const v = ent(p); if (/\p{L}/u.test(v)) out.push({ t: v, src, ctx, a: '' }); }
}
// balisage statique
const mk = markup.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');
pieces(mk.slice(mk.indexOf('<body')), 'html', '');
const ast = acorn.parse(js, { ecmaVersion: 'latest', sourceType: 'script', locations: true });
const ctxOf = (anc) => { for (let k = anc.length - 2; k >= 0; k--) { const a = anc[k]; if (a.type === 'CallExpression') { const c = a.callee; return 'call:' + (c.type === 'MemberExpression' ? (c.property.name || '') : c.name || ''); } if (a.type === 'Property') return 'prop:' + (a.key.name || a.key.value); if (a.type === 'VariableDeclarator') return 'var:' + (a.id.name || ''); if (a.type === 'AssignmentExpression') return 'asg:' + js.slice(a.left.start, a.left.end).slice(-30); } return ''; };
walk.ancestor(ast, {
  Literal(n, _, anc) { if (typeof n.value === 'string' && /\p{L}/u.test(n.value)) { if (anc.at(-2)?.type === 'Property' && anc.at(-2).key === n) return; if (anc.at(-2)?.type === 'MemberExpression' && anc.at(-2).property === n) return; pieces(n.value, 'js:' + n.loc.start.line, ctxOf(anc)); } },
  TemplateLiteral(n, _, anc) { if (anc.at(-2)?.type === 'TaggedTemplateExpression') return; const ctx = ctxOf(anc); n.quasis.forEach((q, k) => { const v = q.value.cooked ?? q.value.raw; if (/\p{L}/u.test(v)) pieces(v, 'js:' + q.loc.start.line + (n.quasis.length > 1 ? '~' + k : ''), ctx); }); },
});
fs.writeFileSync(process.argv[3], JSON.stringify(out, null, 0));
const u = new Set(out.map(o => o.t.trim())); console.log(out.length, 'fragments', u.size, 'uniques');
