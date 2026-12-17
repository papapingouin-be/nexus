/* SVG autonome. L’aperçu, le presse-papiers et le fichier utilisent la même source vérifiée. */
const SVG_MAX = 200000;
const SVG_NS = 'http://www.w3.org/2000/svg';
const SVG_OPEN = '<svg xmlns="' + SVG_NS + '" viewBox="0 0 256 256">';
const SVG_ELEMENTS = new Set(('svg g defs desc title metadata symbol use switch clipPath mask pattern marker ' +
  'linearGradient radialGradient stop rect circle ellipse line polyline polygon path text tspan textPath ' +
  'filter feBlend feColorMatrix feComponentTransfer feComposite feConvolveMatrix feDiffuseLighting ' +
  'feDisplacementMap feDistantLight feDropShadow feFlood feFuncA feFuncB feFuncG feFuncR feGaussianBlur ' +
  'feMerge feMergeNode feMorphology feOffset fePointLight feSpecularLighting feSpotLight feTile feTurbulence').split(' '));

function looksLikeSvg(text) {
  return /^(?:<\?xml\b[^>]*>\s*)?<svg[\s/>]/i.test(text);
}

function svgSanitize(code) {
  if (code.length > SVG_MAX) throw Error('SVG trop long.');
  if (/<!DOCTYPE|<!ENTITY/i.test(code)) throw Error('Les déclarations de type et les entités externes sont exclues.');
  // Les fragments issus d’une page HTML omettent souvent l’espace de noms XML.
  code = code.replace(/<svg(?=[\s/>])([^>]*)>/, (tag, attrs) =>
    /\sxmlns\s*=/.test(attrs) ? tag : '<svg xmlns="' + SVG_NS + '"' + attrs + '>');
  const doc = new DOMParser().parseFromString(code, 'image/svg+xml');
  if (doc.querySelector('parsererror')) throw Error('Le SVG est incomplet ou sa syntaxe XML est incorrecte.');
  const root = doc.documentElement;
  if (root.localName !== 'svg' || root.namespaceURI !== SVG_NS) throw Error('La racine doit être une balise svg.');
  for (const el of [root, ...root.querySelectorAll('*')]) {
    if (el.namespaceURI !== SVG_NS || !SVG_ELEMENTS.has(el.localName)) throw Error('Le dessin contient une balise non autorisée.');
    for (const a of [...el.attributes]) {
      const n = a.localName.toLowerCase(), v = a.value.trim();
      const external = /url\s*\(/i.test(v.replace(/url\s*\(\s*(['"]?)#[\w.:-]+\1\s*\)/gi, ''));
      if (n.startsWith('on') || n === 'base' || n === 'src' || external ||
          (n === 'href' && !/^#[\w.:-]+$/.test(v)) || (n === 'style' && /@|\\|\/\*/.test(v))) el.removeAttributeNode(a);
    }
  }
  return new XMLSerializer().serializeToString(root);
}

function svgInfo(text, cls = '') {
  $('svgInfo').textContent = text; $('svgInfo').className = cls;
}
// Uniquement pour une réponse du modèle. En XML, une forme sans contenu
// doit se terminer par />. Ne jamais inventer un attribut, une forme ou une valeur.
function svgCloseShapes(code) {
  return code.replace(/<(rect|circle|ellipse|line|polyline|polygon|path)\b(?:[^<>"']|"[^"]*"|'[^']*')*>(?=\s*<)/g,
    tag => tag.endsWith('/>') ? tag : tag.slice(0, -1) + '/>');
}
function svgShow(code, generated = false) {
  const box = $('svgOut');
  box.replaceChildren();
  let clean, repaired = false;
  try {
    clean = svgSanitize(code);
  } catch (e) {
    if (generated && code.length <= SVG_MAX) {
      const closed = svgCloseShapes(code);
      if (closed !== code) {
        try { clean = svgSanitize(closed); repaired = true; } catch { /* Conserver le diagnostic initial. */ }
      }
    }
    if (!clean) { svgInfo('Affichage impossible · ' + e.message, 'err'); return ''; }
  }
  const source = document.createElement('div'), actions = document.createElement('div');
  const label = document.createElement('strong'), pre = document.createElement('pre');
  const copy = document.createElement('button'), dl = document.createElement('a'), img = document.createElement('img');
  source.className = 'svgSource'; actions.className = 'svgActions';
  label.textContent = 'Code SVG'; pre.textContent = clean;
  copy.type = 'button'; copy.textContent = 'Copier le SVG';
  copy.onclick = async () => {
    try { await navigator.clipboard.writeText(clean); copy.textContent = 'Copié'; }
    catch { copy.textContent = logCopyFallback(clean) ? 'Copié' : 'Sélectionnez le code'; }
  };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(clean);
  img.alt = 'Aperçu du dessin SVG';
  dl.href = img.src; dl.download = 'sortie.svg'; dl.textContent = 'Télécharger le SVG';
  actions.append(label, copy, dl); source.append(actions, pre); box.append(source, img);
  svgInfo(repaired ? 'NEXUS a refermé les balises de formes incomplètes. XML vérifié.' :
    generated ? 'SVG généré · XML vérifié.' : 'SVG fourni · XML vérifié.');
  return clean;
}

// En guidage local, les mots explicites réduisent les choix de la grammaire.
// Une demande ambiguë reste ouverte au modèle. Aucune valeur n’est injectée après le calcul.
function svgConstraints(text) {
  const words = new Set(text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').match(/[a-z]+/g) || []);
  const has = names => names.split(' ').some(n => words.has(n));
  const shapes = {rect:'carre square rectangle', circle:'cercle circle disque rond', ellipse:'ellipse ovale oval', line:'ligne line segment', polygon:'triangle polygone polygon'};
  const colors = {red:'red rouge', blue:'blue bleu bleue', green:'green vert verte', orange:'orange', purple:'purple violet violette', black:'black noir noire', white:'white blanc blanche', yellow:'yellow jaune', pink:'pink rose', gray:'gray grey gris grise', brown:'brown brun marron', cyan:'cyan'};
  const selected = map => Object.keys(map).filter(k => has(map[k]));
  const tags = selected(shapes), fills = selected(colors);
  return {tags: tags.length ? tags : Object.keys(shapes), fills: fills.length ? fills : Object.keys(colors),
    square: has('carre square'), centered: has('centre centree center centered milieu')};
}

async function svgGenerate(text) {
  $('svgOut').replaceChildren();
  const local = !isAltPack(packById(S.loaded));
  const guide = local && $('svgGuide').checked ? svgConstraints(text) : null;
  svgInfo(guide ? 'Décodage guidé · ' + guide.tags.join(', ') + ' · ' + guide.fills.join(', ') :
    local ? 'NEXUS fournit la balise svg. Le modèle écrit les formes…' : 'Génération du SVG…');
  const instruction = 'Output only SVG XML. Start with ' + SVG_OPEN +
    '\nDraw the requested shapes and colors. Coordinates range from 0 to 256. ' +
    'For a square use rect with equal width and height. For a circle use circle with cx, cy and r. ' +
    'Quote attributes. Close each shape with /> and finish with </svg>. No HTML, images, links, Markdown or explanation.';
  const ok = await startRun({svg: true, tools: false, text, svgInstruction: instruction, svgGuide: guide,
    svgPrefix: local ? SVG_OPEN + '\n  <' : ''});
  if (!ok) svgInfo('Génération impossible · ' + $('hint').textContent, 'err');
}

function svgAuto() {
  const text = (R.svgPrefix || '') + R.text.trimEnd();
  const start = text.search(/<svg(?=[\s>])/);
  const end = text.lastIndexOf('</svg>');
  if (start < 0 || end < start || /<(?:html|div|img|body|head|a|ul|li|span|h[1-6])\b/i.test(text)) {
    $('svgOut').replaceChildren();
    const why = start < 0 || /<(?:html|div|img|body)\b/i.test(text) ? 'Le modèle a répondu dans un autre format.' :
      R.end === 'limite' ? 'Le SVG est incomplet. Augmentez la limite de tokens et relancez.' : 'Le modèle n’a pas terminé le SVG.';
    svgInfo('Aucun SVG valide · ' + why, 'err');
    return '';
  }
  return svgShow(text.slice(start, end + 6), true);
}
