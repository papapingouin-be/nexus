// Assemblage du manuel NEXUS 1.1 (.docx)
const fs = require('fs');
const L = require('./lib');
const { D, P, H1, H2, H3, kicker, lead, small, pb, steps, bullets, callout, table, figure, COL, W, PROV } = L;
const { Document, Packer, Paragraph, TextRun, AlignmentType, LevelFormat, Footer, Header, PageNumber, TableOfContents, TabStopType, BorderStyle, ImageRun } = D;
const C1 = require('./content1'), C2 = require('./content2'), C3 = require('./content3');

const SHA11 = '0e4964d9c96a7df3001ae30f4cbd43ede57ded734f608af80722b70a21eae05a';

function cover() {
  const img = fs.readFileSync(L.IMG + '/d-00-couverture.jpg');
  return [
    new Paragraph({ spacing: { after: 0 }, children: [new TextRun({ text: 'LABORATOIRE D’IA LOCALE · VERSION 1.1', bold: true, size: 18, color: COL.teal, characterSpacing: 60 })] }),
    new Paragraph({ spacing: { before: 120, after: 0 }, children: [new TextRun({ text: 'NEXUS', bold: true, size: 120, color: COL.navy, characterSpacing: 80 })] }),
    new Paragraph({ spacing: { after: 120 }, children: [new TextRun({ text: 'Manuel d’utilisation', size: 56, color: COL.teal })] }),
    new Paragraph({ spacing: { after: 360 }, children: [new TextRun({ text: 'Comprendre une IA générative en la faisant tourner : du premier token au circuit traçable, en 15 chapitres et 17 exercices.', size: 26, color: '3D5663' })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 360, line: 240, lineRule: 'auto' }, children: [new ImageRun({ type: 'jpg', data: img, transformation: { width: 642, height: Math.round(642 * 1105 / 2400) }, altText: { title: 'Illustration de couverture', description: 'Tokens, transformeur et probabilités du mot suivant', name: 'couverture' } })] }),
    ...L.table(null, [[ '**Logiciel**\nNEXUS 1.1 · un fichier HTML\nTransformers.js 3.8.1', '**Modèle de référence**\nSmolLM2-135M-Instruct q4\nencodeurs MiniLM / E5', '**Édition**\nDécembre 2026\nfrançais' ]], [3212, 3213, 3213], { size: 18 }),
    small('Ce manuel suit le contrat de mesure de NEXUS : chaque valeur citée est observée [OBS], estimée [EST], illustrative [ILL] ou non disponible [N.D.]. Les comportements non vérifiés sur SmolLM2 réel sont signalés comme tels.', { before: 200 }),
  ];
}

function toc() {
  return [pb(), kicker('Sommaire'), H1('Table des matières'),
    small('Si la table est vide, faites un clic droit dessus puis « Mettre à jour les champs » (Word met aussi la table à jour à l’ouverture du fichier si vous l’acceptez).', { after: 200 }),
    new TableOfContents('Table des matières', { hyperlink: true, headingStyleRange: '1-2' })];
}

function annexes() {
  const ex = [
    [1, 'Votre première consigne', 'm02-premiere-consigne', '3', 'MÉCANISME', 'VÉRIFIÉ'],
    [2, 'Le français coûte-t-il plus cher ?', 'm03-cout-francais', '4', 'MODÈLE', 'NON VÉRIFIÉ'],
    [3, 'Majuscule et espace changent les IDs', 'm03-casse-espace', '4', 'MÉCANISME', 'VÉRIFIÉ'],
    [4, 'Ce que le gabarit ajoute', 'm03-gabarit', '4', 'MÉCANISME', 'VÉRIFIÉ'],
    [5, 'La réponse courte est le début de la longue', 'm05-court-long', '6', 'MÉCANISME', 'VÉRIFIÉ'],
    [6, 'Le cache K/V grandit d’une position par pas', 'm05-cache-kv', '6', 'MÉCANISME', 'VÉRIFIÉ'],
    [7, 'Même graine, même texte', 'm06-graine', '7', 'MÉCANISME', 'VÉRIFIÉ'],
    [8, 'top-k = 1 revient au choix glouton', 'm06-topk1', '7', 'MÉCANISME', 'VÉRIFIÉ'],
    [9, 'La température élargit le choix', 'm06-temperature', '7', 'MÉCANISME', 'VÉRIFIÉ'],
    [10, 'La pénalité casse les répétitions', 'm06-penalite', '7', 'MODÈLE', 'PARTIEL'],
    [11, 'Le prefill et un pas de decode', 'm07-prefill-decode', '8', 'MESURE', 'À MESURER'],
    [12, 'Un prompt long retarde le premier token', 'm07-prompt-long', '8', 'MESURE', 'À MESURER'],
    [13, 'CPU ou GPU ?', 'm07-cpu-gpu', '8', 'MESURE', 'PARTIEL'],
    [14, 'Le sens en vecteurs', 'm08-sens', '9', 'MODÈLE', 'VÉRIFIÉ'],
    [15, 'Le RAG retrouve la bonne source', 'm10-rag-source', '11', 'MÉCANISME', 'PARTIEL'],
    [16, 'Écrire un appel d’outil', 'm11-appel-outil', '12', 'MÉCANISME', 'VÉRIFIÉ'],
    [17, 'Un appel refusé par le schéma', 'm11-schema', '12', 'MÉCANISME', 'VÉRIFIÉ'],
  ];
  const limits = [
    ['Modèles validés', 'SmolLM2-135M-Instruct q4 est le modèle de référence. Les modèles plus grands (360M) et multilingues n’ont pas été validés dans NEXUS.'],
    ['Calcul', 'CPU par défaut (ONNX Runtime WASM, 1 thread : en file:// la page n’est pas isolée, donc pas de threads WASM). GPU (WebGPU) au choix pour le LLM seulement, avec repli CPU signalé. WebGPU testé uniquement sur un adaptateur logiciel (SwiftShader) avec un pack de test : aucun gain de vitesse n’est établi. L’encodeur reste sur CPU.'],
    ['Exercices', 'Les résultats attendus de type MODÈLE n’ont pas été vérifiés avec SmolLM2 réel. Les critères ne jugent pas le sens d’une réponse : seulement des faits observés.'],
    ['Mémoire', 'Mémoire WASM observée ; cache K/V estimé (tenseurs JS du worker, hors mémoire WASM ; sur GPU, calculé depuis les dimensions) ; mémoire du GPU, activations et buffers internes : N.D.'],
    ['Qualité', 'Un modèle de 135 M de paramètres se trompe souvent, surtout en français. NEXUS montre le mécanisme, pas une réponse fiable.'],
    ['RAG', 'Le RAG ne supprime pas les hallucinations. Le budget de passages est exact pour le tokenizer du LLM ; la pertinence dépend de l’encodeur.'],
    ['Documents', 'Extraction : texte, Markdown, CSV, JSON, HTML. PDF et DOCX ne sont pas lus dans le navigateur : les convertir en texte.'],
    ['Outils', 'SmolLM2-135M propose rarement un appel valide. NEXUS le montre sans le corriger. Aucun code produit par le modèle n’est exécuté.'],
    ['Circuits', '8 types de composants fixes. Pas d’exécution parallèle : un seul LLM et un seul encodeur à la fois.'],
    ['Stockage', 'Stockage du navigateur en file:// vérifié sous Chromium (Chrome), non testé ailleurs. Effacer les données du navigateur efface l’index et les circuits : les exporter.'],
    ['Reproductibilité', 'Même graine = même texte sur la même machine et la même version. Entre machines, des écarts infimes de calcul flottant restent possibles (non mesuré).'],
    ['Recette', 'Packs de test à poids aléatoires et MiniLM réel. SmolLM2 et E5 réels n’ont pas pu être exécutés dans l’environnement de recette : à valider sur votre machine.'],
  ];
  const glossary = [
    ['Agent', 'Programme qui fait tourner une boucle : le modèle propose une action, le programme l’exécute, le modèle lit le résultat.', '12'],
    ['Attention', 'Mécanisme par lequel chaque token pondère les tokens précédents.', '5'],
    ['Cache K/V', 'Mémoire des clés et valeurs déjà calculées, pour accélérer le decode.', '6'],
    ['Circuit', 'Assemblage de composants reliés par des données typées, vérifié avant exécution.', '13'],
    ['Decode', 'Phase où le modèle produit un token par pas.', '6'],
    ['Débit', 'Tokens produits par seconde pendant le decode.', '8'],
    ['Embedding', 'Vecteur qui représente un token (dans le LLM) ou un texte entier (encodeur).', '5, 9'],
    ['Encodeur', 'Modèle qui transforme un texte en un vecteur de sens.', '9'],
    ['EOS', 'Token spécial de fin de séquence.', '3, 4'],
    ['Gabarit', 'Format de conversation balisé dans lequel NEXUS enveloppe votre message.', '4'],
    ['Glouton', 'Mode de sélection qui prend toujours le candidat le plus probable.', '7'],
    ['Graine', 'Nombre de départ qui rend le tirage reproductible.', '7'],
    ['Hallucination', 'Affirmation fausse produite avec assurance.', '3, 11'],
    ['Index', 'Ensemble des passages, de leurs positions et de leurs vecteurs, avec la signature de l’encodeur.', '10'],
    ['Inférence', 'Utilisation d’un modèle déjà entraîné. NEXUS ne fait que de l’inférence.', '1'],
    ['Logit', 'Score brut donné par le modèle à chaque token possible.', '5, 7'],
    ['Paramètre', 'Nombre appris pendant l’entraînement (on dit aussi poids).', '5'],
    ['Prefill', 'Passage du prompt entier dans le réseau, avant le premier token.', '6'],
    ['Quantification', 'Stockage des poids sur moins de bits (q4 : environ 4 bits).', '1'],
    ['RAG', 'Génération augmentée par la recherche : des passages trouvés sont injectés dans le prompt.', '11'],
    ['Similarité cosinus', 'Mesure de l’angle entre deux vecteurs ; 1 = même direction.', '9'],
    ['Température', 'Réglage qui resserre ou aplatit la distribution de probabilités.', '7'],
    ['Token', 'Morceau de texte avec un numéro (ID) dans le vocabulaire.', '4'],
    ['top-k, top-p', 'Filtres qui ne gardent que les candidats les plus probables.', '7'],
    ['Trace', 'Enregistrement complet d’une exécution de circuit, rejouable.', '13'],
    ['TTFT', 'Temps jusqu’au premier token.', '8'],
    ['WebGPU', 'Interface du navigateur pour calculer sur la carte graphique.', '8'],
  ];
  return [
    pb(), kicker('Annexes'), H1('Annexe A · Les 17 exercices'),
    P('Le statut résume la recette automatique de NEXUS 1.1. « Vérifié » signifie vérifié avec le pack de test (ou MiniLM réel pour l’exercice 14), **pas** avec SmolLM2 réel.'),
    ...table(['N°', 'Exercice', 'Identifiant', 'Ch.', 'Type', 'Statut'], ex.map(r => [String(r[0]), r[1], '`' + r[2] + '`', r[3], `[${r[4]}]`, `[${r[5]}]`]), [500, 3200, 2350, 500, 1500, 1588], { size: 17 }),

    pb(), H1('Annexe B · Dépannage'),
    ...table(['Symptôme', 'Que faire'], [
      ['« Charger » reste grisé', 'Les 3 fichiers du moteur et les 5 fichiers du modèle doivent être présents (cadre STOCKAGE → Gérer).'],
      ['GPU choisi, mais calcul sur CPU', 'Aucun adaptateur WebGPU : NEXUS a fait un repli signalé. Vérifiez le pilote graphique ou le navigateur ; le CPU reste la configuration de référence.'],
      ['Un exercice refuse de démarrer', 'Lisez le prérequis en rouge : LLM ou encodeur non chargé, index vide.'],
      ['Le RAG est refusé', 'Chargez l’encodeur qui a construit l’index, ou réindexez (vue Index → ↻ Réindexer).'],
      ['Un circuit ne démarre pas', 'Lisez la vérification ; les composants grisés ne sont pas prêts.'],
      ['Index ou exercices disparus', 'Les données du navigateur ont été effacées : réimportez vos exports JSON.'],
      ['Réponses incohérentes', 'Normal pour un modèle de 135 M de paramètres, surtout en français. C’est le mécanisme qui est montré.'],
      ['Texte illisible avec des « � »', 'Un fragment de caractère est incomplet tant que le token suivant n’est pas arrivé (arrêt au milieu d’un mot). Avec un pack de test, le texte est illisible par construction.'],
    ], [3000, 6638]),

    pb(), H1('Annexe C · Vos données et votre vie privée'),
    P('NEXUS ne fait **aucun appel réseau** en dehors du téléchargement que vous déclenchez vous-même. Les fichiers de modèles restent dans votre dossier ; NEXUS ne les copie pas dans le navigateur. Le panneau ⓘ → **Données et mémoire** montre les moteurs chargés (**⏏ Décharger**), chaque réglage enregistré avec sa taille et un bouton **Effacer**, l’index avec l’occupation mesurée par le navigateur, et **Tout effacer**, qui demande une confirmation.'),
    ...figure('s-60-apropos-data.jpg', 'ⓘ → Données et mémoire', null, PROV.pack),

    pb(), H1('Annexe D · Traçabilité'),
    P('ⓘ → **Traçabilité** affiche la version, les empreintes SHA-256 des versions précédentes, les modèles et l’index de la session et les capacités du navigateur [OBS]. **⇣ Exporter la fiche de traçabilité** produit un JSON à joindre à tout compte rendu.'),
    ...table(['Fichier', 'Taille', 'SHA-256'], [['`nexus-v1.1.html`', '455 789 octets', '`' + SHA11 + '`']], [2300, 1700, 5638], { size: 16 }),
    ...figure('s-60-apropos-trace.jpg', 'ⓘ → Traçabilité', null, PROV.pack),
    H2('À vérifier sur votre machine'),
    ...steps([
      'Vue Inférence, STOCKAGE : choisir GPU, charger SmolLM2, lancer ⚖ GPU et conserver le JSON exporté (`nexus-banc-cpu-gpu.json`).',
      'Vue Exercices : lancer les 17 exercices avec SmolLM2 réel et exporter « Mes résultats ».',
      'Sur un GPU matériel, comparer le rapport GPU/CPU sur la même demande.',
    ]),

    pb(), H1('Annexe E · Limites connues'),
    P('Les mêmes limites sont affichées dans l’application (ⓘ → Limites connues). Le critère de réussite de NEXUS est de pouvoir utiliser et comprendre les mécanismes, pas le nombre de fonctionnalités.'),
    ...table(['Domaine', 'Limite'], limits, [2000, 7638], { size: 18 }),

    pb(), H1('Annexe F · Glossaire'),
    ...table(['Terme', 'Définition', 'Ch.'], glossary, [2000, 6738, 900], { size: 18 }),

    pb(), H1('Annexe G · Provenance des illustrations'),
    ...table(['Type', 'Conditions'], [
      ['Captures (« Capture NEXUS 1.1 »)', 'Refaites pour ce manuel le 4 décembre 2026 sur `nexus-v1.1.html` non modifié, Chrome piloté par Playwright, fenêtre 1366×768, `file://`, hors ligne. LLM : pack de test à poids aléatoires (2 couches, d = 64, vocabulaire 466, fenêtre 4096) placé sous les noms de SmolLM2, moteur Transformers.js 3.8.1 réel. Encodeur : all-MiniLM-L6-v2 réel (FP32). Corpus : `corpus-rag`.'],
      ['Captures GPU (« recette 1.1 »)', 'Reprises de `recette-1.1/shots110` : Chrome avec `--enable-unsafe-webgpu`, adaptateur logiciel SwiftShader.'],
      ['Schémas [ILL]', 'Dessinés pour ce manuel. Ils expliquent un mécanisme ; les nombres qu’ils montrent sont des exemples.'],
      ['Valeurs de SmolLM2', 'Dimensions tirées du `config.json` public de SmolLM2-135M : 30 couches, 576, 9 têtes de requête, 3 têtes K/V de taille 64, MLP 1 536, vocabulaire 49 152. À vérifier dans votre carte du modèle [OBS].'],
      ['Résultats des exercices', 'Recette automatique 1.1 : 17 PASS, 0 FAIL, 2 NON EXÉCUTÉ (SmolLM2 réel, GPU matériel). Journaux dans `recette-1.1/logs`.'],
    ], [2600, 7038], { size: 18 }),
    H2('Sources'),
    ...bullets([
      'Cours « Cours d’intelligence artificielle avec NEXUS 1.0 » (13 modules), dont sont tirés les exercices et les exemples travaillés.',
      '`doc/GUIDE-UTILISATEUR.md`, `doc/DOC-TECHNIQUE.md`, `doc/LIMITES-CONNUES.md`, `doc/TRACABILITE.md`.',
      '`rapport-nexus-v1.1.md` et `recette-1.1/` (journaux, captures GPU).',
      '`exemples-circuits/LISEZMOI.md`, `corpus-rag/questions.md`.',
    ]),
  ];
}

const children = [
  ...C1.intro(), ...C1.contrat(), ...C1.partie1(), ...C2.partie2(), ...C3.partie3(), ...C3.partie4(), ...C3.partie5(), ...annexes(),
];

const footer = new Footer({ children: [new Paragraph({ border: { top: { style: BorderStyle.SINGLE, size: 4, color: COL.line, space: 6 } }, tabStops: [{ type: TabStopType.RIGHT, position: W }],
  children: [new TextRun({ text: 'NEXUS 1.1 · Manuel d’utilisation', size: 16, color: COL.gray }), new TextRun({ children: ['\t', PageNumber.CURRENT], size: 16, color: COL.teal, bold: true })] })] });

const doc = new Document({
  creator: 'NEXUS', title: 'NEXUS 1.1 — Manuel d’utilisation', description: 'Manuel d’utilisation pratique et progressif de NEXUS 1.1',
  features: { updateFields: true },
  styles: {
    default: { document: { run: { font: 'Calibri', size: 21, color: '1D3340' }, paragraph: { spacing: { line: 288, lineRule: 'auto' } } } },
    paragraphStyles: [
      { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: 'Calibri', size: 52, bold: true, color: COL.navy }, paragraph: { spacing: { before: 60, after: 160 }, keepNext: true, outlineLevel: 0 } },
      { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: 'Calibri', size: 30, bold: true, color: COL.teal }, paragraph: { spacing: { before: 300, after: 120 }, keepNext: true, outlineLevel: 1 } },
      { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: 'Calibri', size: 24, bold: true, color: COL.navy }, paragraph: { spacing: { before: 220, after: 100 }, keepNext: true, outlineLevel: 2 } },
    ],
  },
  numbering: { config: [
    { reference: 'steps', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { run: { bold: true, color: COL.teal }, paragraph: { indent: { left: 567, hanging: 397 } } } }] },
    { reference: 'bul', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { run: { color: COL.teal }, paragraph: { indent: { left: 567, hanging: 340 } } } }] },
  ] },
  sections: [
    { properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } }, children: cover() },
    { properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134, footer: 567 }, pageNumbers: { start: 2 } } }, footers: { default: footer }, children: [...toc().slice(1), ...children] },
  ],
});
Packer.toBuffer(doc).then(b => { fs.writeFileSync(process.argv[2] || '/root/work/man/NEXUS-1.1-manuel.docx', b); console.log('ok', b.length); });
