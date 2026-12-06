/* =====================================================================
   1.1 — EXERCICES et MODE GPU (WebGPU)
   Exercices : l'apprenant pose une consigne, observe la sortie réelle du moteur et la compare à un résultat
   attendu, critère par critère. Chaque résultat attendu dit de quel type il est :
     MÉCANISME  — vrai quel que soit le modèle (déterminisme, limites, cache, budget…), vérifiable partout ;
     MODÈLE     — dépend des fichiers du modèle (tokenizer, poids) : indicatif, non vérifié sur SmolLM2 réel ;
     MESURE     — dépend de la machine et du moment : à observer, jamais garanti.
   Aucun critère n'est évalué « à la main » par NEXUS : sans donnée observée, le critère est NON ÉVALUÉ.
   GPU : le calcul du LLM peut être confié à WebGPU (ONNX Runtime Web, même fichier JSEP). Le banc CPU/GPU
   charge successivement les deux backends et ne compare que des valeurs observées sur cette machine.
   ===================================================================== */
const EX_FORMAT = 'nexus-exercises', EX_VERSION = 1;
const EX_BASE = {max: 48, sample: false, temperature: 1, top_k: 0, top_p: 1, penalty: 1};
const EX_KINDS = {llm: 'génération', tokenize: 'tokenizer', embed: 'encodeur', tool: 'outil', bench: 'banc CPU/GPU'};
const EX_EXP = {
  mecanisme: ['MÉCANISME', 'vrai quel que soit le modèle : vérifiable sur votre machine comme dans la recette'],
  modele: ['MODÈLE', 'dépend des fichiers du modèle (tokenizer, poids) : indicatif, non vérifié sur SmolLM2 réel'],
  mesure: ['MESURE', 'dépend de la machine et du moment : à observer, jamais garanti']};
const LONG_TXT = 'A relay is an electrically operated switch. It has a coil, an armature, a spring and one or more sets of contacts. When a current flows through the coil, it creates a magnetic field that pulls the armature and closes or opens the contacts. When the current stops, the spring brings the armature back. Relays let a small control signal switch a much larger load, and they isolate the control circuit from the power circuit. Explain this in two sentences.';
const BUILTIN_EX = [
  {id: 'm02-premiere-consigne', module: 2, title: 'Votre première consigne', kind: 'llm',
    objective: 'Voir qu\'une génération s\'arrête soit par le token de fin, soit par la limite de tokens.',
    instructions: 'Écrivez une consigne courte (en anglais, langue de SmolLM2). Prédisez comment la réponse se terminera, puis lancez.',
    input: {text: 'Write one sentence about the sea.', editable: true}, runs: [{label: 'run', gen: {max: 40}}],
    expected: {kind: 'mecanisme', text: 'Au plus 40 tokens. Fin par EOS (le modèle « choisit » de s\'arrêter) ou par la limite. Le contenu, lui, n\'est pas jugé.'},
    criteria: [{type: 'tokens_max', n: 40}, {type: 'end_in', values: ['EOS', 'limite']}],
    questions: [{q: 'La réponse est-elle vraie ? Comment le sauriez-vous ?', a: 'NEXUS ne juge pas la vérité : il montre le mécanisme. Un modèle de 135 M de paramètres compose un texte plausible, pas une réponse vérifiée. Pour juger, il faut une source (module 10, RAG).'}]},
  {id: 'm03-cout-francais', module: 3, title: 'Le français coûte-t-il plus cher ?', kind: 'tokenize',
    objective: 'Comparer le nombre de tokens d\'une phrase anglaise et de sa traduction française.',
    instructions: 'Une phrase par ligne. Prédisez laquelle produit le plus de tokens, puis lancez.',
    input: {text: 'The cat sleeps on the sofa.\nLe chat dort sur le canapé.', editable: true},
    expected: {kind: 'modele', text: 'La ligne 1 (anglais) compte moins de tokens que la ligne 2 (français) : le tokenizer de SmolLM2 a été appris surtout sur de l\'anglais. Le décodage des IDs redonne exactement le texte.'},
    criteria: [{type: 'tok_lt', a: 0, b: 1}, {type: 'roundtrip'}],
    questions: [{q: 'Pourquoi une phrase plus longue en tokens coûte-t-elle plus cher ?', a: 'Chaque token est une position de plus à calculer (prefill, cache K/V) et occupe la fenêtre de contexte. À sens égal, une langue mal couverte par le vocabulaire coûte plus de calcul et de mémoire.'}]},
  {id: 'm03-casse-espace', module: 3, title: 'Majuscule et espace changent les IDs', kind: 'tokenize',
    objective: 'Voir que « Hello », « hello » et «  hello » (espace devant) sont des suites d\'IDs différentes.',
    instructions: 'Une forme par ligne (la troisième commence par une espace). Prédisez lesquelles ont les mêmes IDs.',
    input: {text: 'Hello\nhello\n hello', editable: true},
    expected: {kind: 'mecanisme', text: 'Trois suites d\'IDs différentes : un tokenizer BPE au niveau octet (comme celui de SmolLM2) distingue la casse et l\'espace initiale.'},
    criteria: [{type: 'tok_diff', a: 0, b: 1}, {type: 'tok_diff', a: 1, b: 2}, {type: 'roundtrip'}],
    questions: [{q: 'Qu\'en déduire pour un texte saisi avec des majuscules ou des espaces inhabituelles ?', a: 'Le modèle voit d\'autres IDs, donc d\'autres lignes de la table d\'embedding : la même idée écrite autrement est un autre point de départ du calcul.'}]},
  {id: 'm03-gabarit', module: 3, title: 'Ce que le gabarit ajoute', kind: 'llm',
    objective: 'Mesurer combien de tokens le gabarit de conversation ajoute à votre question.',
    instructions: 'Écrivez une question. NEXUS compte les tokens de la question seule, puis ceux du prompt réellement envoyé (gabarit compris).',
    input: {text: 'What is a token?', editable: true}, runs: [{label: 'run', gen: {max: 1}}],
    expected: {kind: 'mecanisme', text: 'Le prompt envoyé compte plus de tokens que la question seule : rôles, balises spéciales et retour à la ligne ajoutés par le gabarit.'},
    criteria: [{type: 'template_overhead', min: 1}],
    questions: [{q: 'Quels tokens spéciaux le gabarit ajoute-t-il ? (Inférence → barre TOKENIZER)', a: 'Pour SmolLM2 : <|im_start|> et <|im_end|> autour de chaque message, les rôles (system, user, assistant) et, selon le gabarit, une consigne système par défaut. Tout cela occupe la fenêtre de contexte.'}]},
  {id: 'm05-court-long', module: 5, title: 'La réponse courte est le début de la longue', kind: 'llm',
    objective: 'Vérifier que la limite de tokens coupe la génération sans la changer.',
    instructions: 'Même demande, mêmes réglages (glouton), limite 16 puis 48. Prédisez la relation entre les deux sorties.',
    input: {text: 'Explain how a relay works in three simple sentences.', editable: true},
    runs: [{label: 'max 16', gen: {max: 16}}, {label: 'max 48', gen: {max: 48}}],
    expected: {kind: 'mecanisme', text: 'Les IDs du run « max 16 » sont exactement le début des IDs du run « max 48 ». Chaque pas ne dépend que du contexte précédent.'},
    criteria: [{type: 'prefix_ids', a: 0, b: 1}, {type: 'tokens_max', run: 0, n: 16}],
    questions: [{q: 'Serait-ce encore vrai avec un tirage aléatoire ?', a: 'Oui si la graine et les réglages sont identiques : NEXUS tire le pas i avec u = H(graine, i). Sans graine fixe, non.'}]},
  {id: 'm05-cache-kv', module: 5, title: 'Le cache K/V grandit d\'une position par pas', kind: 'llm',
    objective: 'Observer le prefill, puis une position de plus dans le cache à chaque pas de decode.',
    instructions: 'Lancez, puis ouvrez Inférence → cellule Cache K/V pour voir la courbe.',
    input: {text: 'Explain how a relay works in three simple sentences.', editable: true}, runs: [{label: 'run', gen: {max: 24}}],
    expected: {kind: 'mecanisme', text: 'Après le prefill, le nombre de positions en cache augmente exactement de 1 à chaque pas. Sur CPU, la taille observée des tenseurs present.* est égale à la formule 2 × couches × têtes K/V × dimension × positions × octets.'},
    criteria: [{type: 'kv_growth'}, {type: 'kv_formula', required: false}],
    questions: [{q: 'Que deviendrait la mémoire du cache pour 8 000 positions ?', a: 'Elle croît linéairement : multipliez la taille par position (cellule Cache K/V, EST) par 8 000. C\'est le prix de ne pas recalculer tout le contexte à chaque pas.'}]},
  {id: 'm06-graine', module: 6, title: 'Même graine, même texte', kind: 'llm',
    objective: 'Vérifier la reproductibilité d\'un tirage aléatoire à graine fixe.',
    instructions: 'Trois runs avec tirage (T = 0,7, top-k 50, top-p 0,9) : graine 42, graine 42 encore, puis graine 43.',
    input: {text: 'Write a short poem about the sea.', editable: true},
    runs: [{label: 'graine 42', gen: {sample: true, temperature: 0.7, top_k: 50, top_p: 0.9, seed: 42, max: 32}}, {label: 'graine 42 (bis)', gen: {sample: true, temperature: 0.7, top_k: 50, top_p: 0.9, seed: 42, max: 32}}, {label: 'graine 43', gen: {sample: true, temperature: 0.7, top_k: 50, top_p: 0.9, seed: 43, max: 32}}],
    expected: {kind: 'mecanisme', text: 'Les deux runs à graine 42 donnent exactement les mêmes IDs. La graine 43 donne très probablement une autre suite (pas garanti : si le modèle est très sûr de lui, les tirages peuvent coïncider).'},
    criteria: [{type: 'same_ids', a: 0, b: 1}, {type: 'diff_ids', a: 0, b: 2, required: false}],
    questions: [{q: 'Pourquoi le hasard peut-il être reproductible ?', a: 'Le « hasard » est un nombre u calculé à partir de la graine et du numéro du pas. Mêmes logits + même u = même token. Entre deux machines, de minuscules écarts de calcul flottant peuvent toutefois changer un choix serré.'}]},
  {id: 'm06-topk1', module: 6, title: 'top-k = 1 revient au choix glouton', kind: 'llm',
    objective: 'Comprendre que top-k = 1 supprime le hasard, quelles que soient la température et la graine.',
    instructions: 'Trois runs : tirage T = 1,5 et top-k = 1 avec la graine 1, puis la graine 2, puis le mode glouton.',
    input: {text: 'Explain how a relay works in three simple sentences.', editable: true},
    runs: [{label: 'k=1 · graine 1', gen: {sample: true, temperature: 1.5, top_k: 1, top_p: 1, seed: 1, max: 24}}, {label: 'k=1 · graine 2', gen: {sample: true, temperature: 1.5, top_k: 1, top_p: 1, seed: 2, max: 24}}, {label: 'glouton', gen: {sample: false, max: 24}}],
    expected: {kind: 'mecanisme', text: 'Les trois runs donnent les mêmes IDs : avec un seul candidat gardé, le tirage n\'a pas le choix, et ce candidat est celui du mode glouton.'},
    criteria: [{type: 'same_ids', a: 0, b: 1}, {type: 'same_ids', a: 0, b: 2}],
    questions: [{q: 'Pourquoi la température ne change-t-elle rien ici ?', a: 'Diviser les logits par T ne change pas leur ordre : le premier reste premier. top-k = 1 ne garde que lui.'}]},
  {id: 'm06-temperature', module: 6, title: 'La température élargit le choix', kind: 'llm',
    objective: 'Voir que top-p garde plus de candidats quand la température monte.',
    instructions: 'Même graine, top-p 0,9 : T = 0,2 puis T = 1,5. Comparez le nombre de candidats gardés au premier pas (Inférence → SÉLECTION).',
    input: {text: 'Write a short poem about the sea.', editable: true},
    runs: [{label: 'T 0,2', gen: {sample: true, temperature: 0.2, top_k: 0, top_p: 0.9, seed: 7, max: 8}}, {label: 'T 1,5', gen: {sample: true, temperature: 1.5, top_k: 0, top_p: 0.9, seed: 7, max: 8}}],
    expected: {kind: 'mecanisme', text: 'Au premier pas (même contexte), T = 1,5 garde au moins autant de candidats que T = 0,2 : une température haute aplatit les probabilités, il faut plus de tokens pour atteindre 90 % de la masse.'},
    criteria: [{type: 'sel_cmp', field: 'nKeep', step: 0, a: 0, b: 1, op: '<='}],
    questions: [{q: 'Calculez à la main : logits 2, 1, 0 à T = 1 puis T = 0,5.', a: 'T = 1 : 66,5 %, 24,5 %, 9,0 %. T = 0,5 (logits 4, 2, 0) : 86,7 %, 11,7 %, 1,6 %. Le premier gagne le plus quand T baisse.'}]},
  {id: 'm06-penalite', module: 6, title: 'La pénalité casse les répétitions', kind: 'llm',
    objective: 'Comparer la diversité des tokens sans et avec pénalité de répétition.',
    instructions: 'Glouton, 64 tokens : pénalité 1 puis 1,5. Comparez la proportion de tokens distincts.',
    input: {text: 'List the days of the week again and again.', editable: true},
    runs: [{label: 'pénalité 1', gen: {max: 64, penalty: 1}}, {label: 'pénalité 1,5', gen: {max: 64, penalty: 1.5}}],
    expected: {kind: 'modele', text: 'Tendance attendue : avec la pénalité, la part de tokens distincts est plus grande (moins de boucles). Pas garanti : cela dépend du modèle et de la consigne.'},
    criteria: [{type: 'distinct_cmp', a: 0, b: 1, op: '<=', required: false}, {type: 'tokens_max', run: 1, n: 64}],
    questions: [{q: 'Pourquoi une pénalité trop forte nuit-elle ?', a: 'Elle pénalise aussi les mots utiles qu\'il faut répéter (articles, noms du sujet) : le texte devient bizarre.'}]},
  {id: 'm07-prefill-decode', module: 7, title: 'Le prefill et un pas de decode', kind: 'llm',
    objective: 'Comparer la durée du passage prefill (tout le prompt) et d\'un passage decode (1 position).',
    instructions: 'Lancez avec un paragraphe. Les durées sont mesurées dans le worker (⌁ Mesures).',
    input: {text: LONG_TXT, editable: true}, runs: [{label: 'run', gen: {max: 16}}],
    expected: {kind: 'mesure', text: 'Sur CPU, le prefill (des dizaines de positions) prend plus longtemps qu\'un pas de decode (une position). Sur GPU, l\'écart peut se réduire : le GPU traite les positions en parallèle.'},
    criteria: [{type: 'measured'}, {type: 'prefill_gt_decode', required: false}],
    questions: [{q: 'Pourquoi le prefill traite-t-il plus de positions par seconde que le decode ?', a: 'Il calcule toutes les positions du prompt en un seul passage (produits de matrices), alors que le decode refait un passage complet pour une seule position.'}]},
  {id: 'm07-prompt-long', module: 7, title: 'Un prompt long retarde le premier token', kind: 'llm',
    objective: 'Relier la longueur du prompt au délai avant le premier token (TTFT).',
    instructions: 'Deux runs : une question très courte, puis un paragraphe. Comparez le TTFT et le prefill.',
    input: {text: 'Hi.', editable: true}, runs: [{label: 'court', gen: {max: 4}}, {label: 'long', text: LONG_TXT, gen: {max: 4}}],
    expected: {kind: 'mesure', text: 'Le prompt long a plus de tokens (certain). Son prefill et son TTFT sont en général plus longs (mesure : à observer).'},
    criteria: [{type: 'prompt_cmp', a: 0, b: 1}, {type: 'metric_cmp', metric: 'preMs', a: 0, b: 1, required: false}, {type: 'metric_cmp', metric: 'ttft', a: 0, b: 1, required: false}],
    questions: [{q: 'Quel segment du TTFT grandit le plus ? (⌁ Mesures)', a: 'Le passage prefill : son coût croît avec le nombre de positions du prompt. Les autres segments (envoi, gabarit) restent petits.'}]},
  {id: 'm07-cpu-gpu', module: 7, title: 'CPU ou GPU ?', kind: 'bench',
    objective: 'Mesurer la même génération sur CPU (WASM) puis sur GPU (WebGPU), et comparer.',
    instructions: 'Le banc décharge le modèle, le recharge sur CPU puis sur GPU, fait 1 run de chauffe et 3 runs mesurés par backend (glouton, 24 tokens). Prédisez lequel sera le plus rapide.',
    input: {text: 'Explain how a relay works in three simple sentences.', editable: true},
    expected: {kind: 'mesure', text: 'Chaque backend est déterministe d\'un run à l\'autre. Le GPU n\'est pas forcément plus rapide pour un modèle de 135 M à un seul flux : à vous de le mesurer. Les IDs CPU et GPU peuvent différer par les arrondis.'},
    criteria: [{type: 'bench_gpu_used'}, {type: 'bench_det'}, {type: 'bench_same_ids', required: false}],
    questions: [{q: 'Pourquoi un GPU peut-il être plus lent qu\'un CPU ici ?', a: 'Un seul flux (batch 1), un petit modèle, des poids q4 à dépaqueter, le lancement de nombreux petits noyaux et les copies entre GPU et mémoire du navigateur : le parallélisme du GPU est peu exploité. Il gagne surtout sur les gros modèles et le prefill de longs prompts.'}]},
  {id: 'm08-sens', module: 8, title: 'Le sens en vecteurs', kind: 'embed',
    objective: 'Voir que deux phrases de même sens ont des vecteurs plus proches qu\'une phrase sans rapport.',
    instructions: 'Ligne 1 : la référence. Ligne 2 : même sens, autres mots. Ligne 3 : sans rapport. Chargez un encodeur (vue Embedding).',
    input: {text: 'How do I restart the relay?\nProcedure to reset the R-17 relay\nThe greenhouse plants need water', editable: true},
    expected: {kind: 'modele', text: 'cos(1, 2) > cos(1, 3). Vérifié dans la recette avec MiniLM-L6 v2 réel ; E5 non testé.'},
    criteria: [{type: 'cos_order', a: 0, b: 1, c: 2}],
    questions: [{q: 'Pourquoi la ligne 2 est-elle proche alors qu\'elle partage peu de mots avec la ligne 1 ?', a: 'L\'encodeur a appris à placer les phrases de même sens au même endroit de l\'espace, au-delà des mots exacts. C\'est ce qui permet la recherche sémantique (module 9).'}]},
  {id: 'm10-rag-source', module: 10, title: 'Le RAG retrouve la bonne source', kind: 'llm',
    objective: 'Vérifier que la recherche injecte le bon document, dans le budget de tokens.',
    instructions: 'Prérequis : encodeur chargé et corpus-rag indexé (vue Index), LLM chargé. Lancez la question Q1 du corpus.',
    input: {text: 'How often must the R-17 relay be inspected?', editable: true}, runs: [{label: 'avec RAG', rag: true, gen: {max: 48}}],
    expected: {kind: 'mecanisme', text: 'Passages injectés de atelier-nord-relais-R17.txt, tokens de passages ≤ budget. La réponse devrait citer « 90 days » (dépend du modèle, non vérifié sur SmolLM2 réel).'},
    criteria: [{type: 'rag_source', doc: 'atelier-nord-relais-R17.txt'}, {type: 'rag_budget'}, {type: 'contains', value: '90', required: false}],
    questions: [{q: 'Si la réponse ne cite pas 90 jours alors que le bon passage est injecté, qui s\'est trompé ?', a: 'Le LLM : la recherche a fait son travail. Le RAG fournit la source, il ne garantit pas que le modèle la lise correctement.'}]},
  {id: 'm11-appel-outil', module: 11, title: 'Écrire un appel d\'outil', kind: 'tool',
    objective: 'Écrire vous-même l\'appel que le modèle devrait proposer, et le faire exécuter.',
    instructions: 'Complétez l\'expression pour calculer la surface d\'une pièce de 12,5 m sur 4 m. NEXUS analyse, valide puis exécute la calculatrice locale.',
    input: {text: '<tool_call>{"name": "calculator", "arguments": {"expression": "..."}}</tool_call>', editable: true},
    expected: {kind: 'mecanisme', text: 'Appel exécuté, résultat 50.'},
    criteria: [{type: 'tool_state', value: 'exécuté'}, {type: 'tool_value', value: 50}],
    questions: [{q: 'Pourquoi NEXUS n\'exécute-t-il jamais un texte libre du modèle comme du code ?', a: 'Un modèle peut produire n\'importe quoi. NEXUS n\'accepte qu\'un appel structuré vers une fonction connue, avec des arguments validés par un schéma.'}]},
  {id: 'm11-schema', module: 11, title: 'Un appel refusé par le schéma', kind: 'tool',
    objective: 'Voir qu\'un argument du mauvais type est refusé, sans conversion implicite.',
    instructions: 'Lancez tel quel : la valeur est une chaîne "5". Puis corrigez-la (nombre 5) et relancez : le critère passe alors en échec, c\'est attendu.',
    input: {text: '<tool_call>{"name": "convert_units", "arguments": {"value": "5", "from": "km", "to": "mi"}}</tool_call>', editable: true},
    expected: {kind: 'mecanisme', text: 'Appel « invalide » : value doit être un nombre. Rien n\'est exécuté.'},
    criteria: [{type: 'tool_state', value: 'invalide'}],
    questions: [{q: 'Pourquoi ne pas convertir "5" en 5 automatiquement ?', a: 'Une conversion implicite cache les erreurs du modèle et peut changer le sens (par exemple "5,2" ou "5 km"). Refuser et renvoyer l\'erreur au modèle est plus sûr et plus instructif.'}]},
];
const DEFAULT_EXPROG = {};
const EXS = {user: [], prog: {}, sel: BUILTIN_EX[0].id, running: false, abort: false, out: {}, live: null, msg: null};
try { EXS.user = JSON.parse(localStorage.getItem('nexus.exercises') || '[]'); if (!Array.isArray(EXS.user)) EXS.user = []; } catch { EXS.user = []; }
try { EXS.prog = JSON.parse(localStorage.getItem('nexus.exprogress') || '{}') || {}; } catch { EXS.prog = {}; }
try { const s = localStorage.getItem('nexus.exercise'); if (s) EXS.sel = s; } catch {}
const saveExUser = () => { try { localStorage.setItem('nexus.exercises', JSON.stringify(EXS.user)); } catch {} };
const saveExProg = () => { try { localStorage.setItem('nexus.exprogress', JSON.stringify(EXS.prog)); localStorage.setItem('nexus.exercise', EXS.sel); } catch {} };
const allEx = () => BUILTIN_EX.concat(EXS.user);
const curEx = () => allEx().find(e => e.id === EXS.sel) || BUILTIN_EX[0];
const exProg = id => EXS.prog[id] || (EXS.prog[id] = {status: 'jamais', attempts: 0, last: null, pred: '', answers: {}, input: null, result: null});
const exInput = ex => { const p = EXS.prog[ex.id]; return p && p.input != null && ex.input?.editable ? p.input : ex.input?.text ?? ''; };
const exLines = ex => exInput(ex).split('\n').map(s => s.replace(/\r$/, '')).filter(s => s.length);
const exHint = (t, c = '') => { const h = $('exHint'); if (!h) return; h.textContent = t; h.className = c; h.title = t; };

/* ---------------- Critères : libellé et évaluation sur des données observées ---------------- */
const CRIT = {
  tokens_max: {label: c => 'Run ' + ((c.run ?? 0) + 1) + ' : au plus ' + c.n + ' tokens générés', ev: (c, o) => { const r = o.runs[c.run ?? 0]; return r ? [r.n <= c.n, r.n + ' IDs générés'] : null; }},
  tokens_min: {label: c => 'Run ' + ((c.run ?? 0) + 1) + ' : au moins ' + c.n + ' tokens générés', ev: (c, o) => { const r = o.runs[c.run ?? 0]; return r ? [r.n >= c.n, r.n + ' IDs générés'] : null; }},
  end_in: {label: c => 'Run ' + ((c.run ?? 0) + 1) + ' : fin par ' + c.values.join(' ou '), ev: (c, o) => { const r = o.runs[c.run ?? 0]; return r ? [c.values.includes(r.end), 'fin « ' + r.end + ' »'] : null; }},
  contains: {label: c => 'Run ' + ((c.run ?? 0) + 1) + ' : la sortie contient « ' + c.value + ' »', ev: (c, o) => { const r = o.runs[c.run ?? 0]; return r ? [r.text.toLowerCase().includes(String(c.value).toLowerCase()), r.text ? '« ' + r.text.slice(0, 60) + (r.text.length > 60 ? '…' : '') + ' »' : 'sortie vide'] : null; }},
  not_contains: {label: c => 'Run ' + ((c.run ?? 0) + 1) + ' : la sortie ne contient pas « ' + c.value + ' »', ev: (c, o) => { const r = o.runs[c.run ?? 0]; return r ? [!r.text.toLowerCase().includes(String(c.value).toLowerCase()), r.text.length + ' caractères'] : null; }},
  regex: {label: c => 'Run ' + ((c.run ?? 0) + 1) + ' : la sortie correspond au motif /' + c.pattern + '/', ev: (c, o) => { const r = o.runs[c.run ?? 0]; if (!r) return null; let re; try { re = new RegExp(c.pattern, c.flags || 'i'); } catch (e) { return [false, 'motif invalide : ' + e.message]; } return [re.test(r.text), 'motif testé sur ' + r.text.length + ' caractères']; }},
  exact: {label: c => 'Run ' + ((c.run ?? 0) + 1) + ' : sortie identique au texte attendu', ev: (c, o) => { const r = o.runs[c.run ?? 0]; return r ? [r.text.trim() === String(c.value).trim(), r.text.trim() === String(c.value).trim() ? 'identique' : 'diffère dès le caractère ' + firstDiff(r.text.trim(), String(c.value).trim())] : null; }},
  ids_equal: {label: c => 'Run ' + ((c.run ?? 0) + 1) + ' : mêmes IDs que le run de référence (' + c.ids.length + ' IDs)', ev: (c, o) => { const r = o.runs[c.run ?? 0]; if (!r) return null; const k = firstDiff(r.ids, c.ids); return [k < 0, k < 0 ? 'identiques' : 'premier écart au pas ' + (k + 1)]; }},
  same_ids: {label: c => 'Runs ' + (c.a + 1) + ' et ' + (c.b + 1) + ' : IDs identiques', ev: (c, o) => { const A = o.runs[c.a], B = o.runs[c.b]; if (!A || !B) return null; const k = firstDiff(A.ids, B.ids); return [k < 0, k < 0 ? A.ids.length + ' IDs identiques' : 'premier écart au pas ' + (k + 1) + ' (' + A.ids[k] + ' / ' + B.ids[k] + ')']; }},
  diff_ids: {label: c => 'Runs ' + (c.a + 1) + ' et ' + (c.b + 1) + ' : IDs différents', ev: (c, o) => { const A = o.runs[c.a], B = o.runs[c.b]; if (!A || !B) return null; const k = firstDiff(A.ids, B.ids); return [k >= 0, k >= 0 ? 'premier écart au pas ' + (k + 1) : 'les deux suites sont identiques']; }},
  prefix_ids: {label: c => 'IDs du run ' + (c.a + 1) + ' = début des IDs du run ' + (c.b + 1), ev: (c, o) => { const A = o.runs[c.a], B = o.runs[c.b]; if (!A || !B) return null; const k = firstDiff(A.ids, B.ids.slice(0, A.ids.length)); return [k < 0 && A.ids.length <= B.ids.length, k < 0 ? A.ids.length + ' premiers IDs identiques (' + A.ids.length + ' / ' + B.ids.length + ')' : 'écart au pas ' + (k + 1)]; }},
  template_overhead: {label: c => 'Le gabarit ajoute au moins ' + c.min + ' token(s) à la question', ev: (c, o) => { const r = o.runs[0]; if (!r || o.plainTok == null || !r.prompt) return null; const d = r.prompt - o.plainTok; return [d >= c.min, 'question seule ' + o.plainTok + ' tokens · prompt envoyé ' + r.prompt + ' tokens · gabarit +' + d]; }},
  kv_growth: {label: () => 'Cache K/V : +1 position à chaque pas de decode', ev: (c, o) => { const r = o.runs[0]; if (!r || !r.kvT || r.kvT.length < 2) return null; let ok = true, bad = null; for (let i = 1; i < r.kvT.length; i++) if (r.kvT[i] - r.kvT[i - 1] !== 1) { ok = false; bad = i; break; } return [ok, 'positions ' + r.kvT[0] + ' → ' + r.kvT.at(-1) + ' en ' + (r.kvT.length - 1) + ' pas' + (bad ? ' · saut au pas ' + bad : '')]; }},
  kv_formula: {label: () => 'Cache K/V observé = formule (CPU)', ev: (c, o) => { const r = o.runs[0]; if (!r || r.kvObs == null) return null; if (r.kvLoc === 'gpu') return [null, 'sur GPU, les tenseurs present.* restent dans la mémoire du GPU : taille calculée depuis leurs dimensions (EST), pas comparable']; return [r.kvObs === r.kvEst, 'observé ' + bytes(r.kvObs) + ' · formule ' + bytes(r.kvEst)]; }},
  sel_cmp: {label: c => 'Pas ' + (c.step + 1) + ' : candidats gardés run ' + (c.a + 1) + ' ' + c.op + ' run ' + (c.b + 1), ev: (c, o) => { const A = o.runs[c.a]?.sel0, B = o.runs[c.b]?.sel0; if (!A || !B) return null; return [cmpOp(A[c.field], B[c.field], c.op), A[c.field] + ' ' + c.op + ' ' + B[c.field] + ' (sur ' + fmt(A.V, 0) + ' tokens du vocabulaire)']; }},
  distinct_cmp: {label: c => 'Part de tokens distincts : run ' + (c.a + 1) + ' ' + c.op + ' run ' + (c.b + 1), ev: (c, o) => { const A = o.runs[c.a], B = o.runs[c.b]; if (!A || !B || !A.n || !B.n) return null; const da = new Set(A.ids).size / A.n, db = new Set(B.ids).size / B.n; return [cmpOp(da, db, c.op), pct(da) + ' ' + c.op + ' ' + pct(db)]; }},
  measured: {label: () => 'Durées prefill et decode mesurées', ev: (c, o) => { const r = o.runs[0]; if (!r) return null; return [r.preMs != null && r.decMed != null, 'prefill ' + (r.preMs != null ? fmt(r.preMs, 1) + ' ms' : '—') + ' · decode (médiane) ' + (r.decMed != null ? fmt(r.decMed, 1) + ' ms' : '—') + ' · ' + (r.device === 'webgpu' ? 'GPU' : 'CPU')]; }},
  prefill_gt_decode: {label: () => 'Le prefill dure plus qu\'un pas de decode', ev: (c, o) => { const r = o.runs[0]; if (!r || r.preMs == null || r.decMed == null) return null; return [r.preMs > r.decMed, fmt(r.preMs, 1) + ' ms (' + r.prompt + ' positions) vs ' + fmt(r.decMed, 1) + ' ms (1 position)']; }},
  prompt_cmp: {label: c => 'Run ' + (c.b + 1) + ' : prompt plus long que le run ' + (c.a + 1), ev: (c, o) => { const A = o.runs[c.a], B = o.runs[c.b]; if (!A || !B) return null; return [B.prompt > A.prompt, A.prompt + ' → ' + B.prompt + ' tokens']; }},
  metric_cmp: {label: c => (c.metric === 'ttft' ? 'TTFT' : 'Prefill') + ' du run ' + (c.b + 1) + ' plus long que celui du run ' + (c.a + 1), ev: (c, o) => { const A = o.runs[c.a], B = o.runs[c.b]; if (!A || !B || A[c.metric] == null || B[c.metric] == null) return null; return [B[c.metric] > A[c.metric], fmt(A[c.metric], 1) + ' ms → ' + fmt(B[c.metric], 1) + ' ms']; }},
  rag_source: {label: c => 'RAG : passages injectés de ' + c.doc, ev: (c, o) => { const r = o.runs[c.run ?? 0]; if (!r) return null; if (!r.rag) return [false, 'aucun passage injecté (RAG inactif ou refusé)']; return [r.rag.docs.includes(c.doc), 'injectés : ' + (r.rag.docs.join(', ') || 'aucun')]; }},
  rag_budget: {label: () => 'RAG : tokens de passages ≤ budget', ev: (c, o) => { const r = o.runs[c.run ?? 0]; if (!r || !r.rag) return r ? [false, 'aucune composition RAG'] : null; return [r.rag.used <= r.rag.budget, r.rag.used + ' ≤ ' + r.rag.budget + ' ?']; }},
  tok_lt: {label: c => 'Ligne ' + (c.a + 1) + ' : moins de tokens que la ligne ' + (c.b + 1), ev: (c, o) => { const A = o.tok?.[c.a], B = o.tok?.[c.b]; if (!A || !B) return null; return [A.ids.length < B.ids.length, A.ids.length + ' vs ' + B.ids.length + ' tokens']; }},
  tok_diff: {label: c => 'Lignes ' + (c.a + 1) + ' et ' + (c.b + 1) + ' : IDs différents', ev: (c, o) => { const A = o.tok?.[c.a], B = o.tok?.[c.b]; if (!A || !B) return null; const k = firstDiff(A.ids, B.ids); return [k >= 0, '[' + A.ids.join(', ') + '] vs [' + B.ids.join(', ') + ']']; }},
  tok_same: {label: c => 'Lignes ' + (c.a + 1) + ' et ' + (c.b + 1) + ' : IDs identiques', ev: (c, o) => { const A = o.tok?.[c.a], B = o.tok?.[c.b]; if (!A || !B) return null; return [firstDiff(A.ids, B.ids) < 0, '[' + A.ids.join(', ') + '] vs [' + B.ids.join(', ') + ']']; }},
  roundtrip: {label: () => 'Décoder les IDs redonne exactement chaque ligne', ev: (c, o) => { if (!o.tok?.length) return null; const bad = o.tok.filter(t => t.back !== t.text).length; return [bad === 0, o.tok.length - bad + ' / ' + o.tok.length + ' lignes identiques après décodage']; }},
  cos_order: {label: c => 'cos(' + (c.a + 1) + ', ' + (c.b + 1) + ') > cos(' + (c.a + 1) + ', ' + (c.c + 1) + ')', ev: (c, o) => { const m = o.emb?.cos; if (!m || !m[c.a] || m[c.a][c.b] == null || m[c.a][c.c] == null) return null; return [m[c.a][c.b] > m[c.a][c.c], fmt(m[c.a][c.b], 3) + ' > ' + fmt(m[c.a][c.c], 3) + ' ? (' + o.emb.model + ')']; }},
  cos_min: {label: c => 'cos(' + (c.a + 1) + ', ' + (c.b + 1) + ') ≥ ' + c.min, ev: (c, o) => { const m = o.emb?.cos; if (!m || m[c.a]?.[c.b] == null) return null; return [m[c.a][c.b] >= c.min, fmt(m[c.a][c.b], 3)]; }},
  tool_state: {label: c => 'Outil : état « ' + c.value + ' »', ev: (c, o) => { const t = o.tool; if (!t) return null; return [t.state === c.value, '« ' + t.state + ' »' + (t.error ? ' · ' + t.error : '')]; }},
  tool_value: {label: c => 'Outil : résultat = ' + c.value, ev: (c, o) => { const t = o.tool; if (!t) return null; const v = t.result && typeof t.result === 'object' ? t.result.value : t.result; return [typeof v === 'number' && Math.abs(v - c.value) <= (c.tol ?? 1e-9), 'résultat ' + JSON.stringify(t.result)]; }},
  bench_gpu_used: {label: () => 'Le GPU (WebGPU) a réellement fait le calcul', ev: (c, o) => { const g = o.bench?.dev?.webgpu; if (!g) return null; if (g.error) return [false, 'chargement GPU impossible : ' + g.error]; if (g.used !== 'webgpu') return [false, 'repli sur CPU : ' + (g.fallback || '?')]; return [true, 'adaptateur ' + adapterText(g.adapter)]; }},
  bench_det: {label: () => 'Chaque backend redonne les mêmes IDs d\'un run à l\'autre', ev: (c, o) => { const B = o.bench; if (!B) return null; const ds = Object.values(B.dev).filter(d => d.runs?.length); if (!ds.length) return null; const ok = ds.every(d => d.det); return [ok, ds.map(d => devName(d.used) + ' : ' + (d.det ? 'identiques' : 'différents')).join(' · ')]; }},
  bench_same_ids: {label: () => 'CPU et GPU produisent les mêmes IDs', ev: (c, o) => { const B = o.bench; if (!B || B.sameIds == null) return B ? [null, 'comparaison impossible (un backend manque ou a replié sur CPU)'] : null; return [B.sameIds, B.sameIds ? 'IDs identiques' : 'premier écart au pas ' + (B.firstDiff + 1) + ' (arrondis de calcul différents)']; }},
};
const cmpOp = (a, b, op) => op === '<' ? a < b : op === '<=' ? a <= b : op === '>' ? a > b : op === '>=' ? a >= b : a === b;
function firstDiff(a, b) { const n = Math.max(a.length, b.length); for (let i = 0; i < n; i++) if (a[i] !== b[i]) return i; return -1; }
const critLabel = c => c.label || (CRIT[c.type] ? CRIT[c.type].label(c) : c.type);
function evalCriteria(ex, o) {
  return (ex.criteria || []).map(c => {
    const req = c.required !== false; let v = null;
    if (o.error && !o.runs?.length && !o.tok && !o.emb && !o.tool && !o.bench) v = null;
    else try { v = CRIT[c.type] ? CRIT[c.type].ev(c, o) : [null, 'critère inconnu']; } catch (e) { v = [null, 'évaluation impossible : ' + e.message]; }
    const status = !v || v[0] === null ? 'ne' : v[0] ? 'ok' : 'ko';
    return {label: critLabel(c), type: c.type, required: req, status, detail: v ? v[1] : (o.error ? 'non évalué : ' + o.error : 'donnée non observée')};
  });
}
function exVerdict(crit) {
  const req = crit.filter(c => c.required);
  if (req.some(c => c.status === 'ko')) return 'échec';
  if (req.some(c => c.status === 'ne') || !req.length) return 'incomplet';
  return 'réussi';
}
const VERDICT = {réussi: ['✓ RÉUSSI', 'ok'], échec: ['✗ ÉCHEC', 'ko'], incomplet: ['◐ NON ÉVALUÉ', 'ne'], jamais: ['○', 'ne']};

/* ---------------- Prérequis ---------------- */
function exBlocker(ex) {
  if (EXS.running) return 'un exercice est déjà en cours';
  if (CIR.running) return 'un circuit est en cours (vue Circuits)';
  if (GB.running) return 'le banc CPU/GPU est en cours';
  if (ex.kind === 'llm' || ex.kind === 'tokenize') { if (!S.loaded) return 'aucun LLM chargé : vue Inférence → Charger'; if (S.phase !== 'ready') return 'LLM occupé (' + S.phase + ')'; }
  if (ex.kind === 'llm' && (ex.runs || []).some(r => r.rag)) { const w = ragBlocker(); if (w) return 'RAG impossible : ' + w; }
  if (ex.kind === 'embed') { if (!E.loaded) return 'aucun encodeur chargé : vue Embedding → Charger'; if (encBusy()) return 'encodeur occupé'; if (exLines(ex).length < 2) return 'au moins deux lignes de texte'; }
  if (ex.kind === 'tokenize' && !exLines(ex).length) return 'aucun texte à tokeniser';
  if (ex.kind === 'llm' && !exInput(ex).trim() && !(ex.runs || []).every(r => r.text)) return 'consigne vide';
  if (ex.kind === 'bench') { const p = packById(activeId); if (!p || p.kind !== 'LLM' || !isComplete(p) || !runtimeReady()) return 'fichiers du LLM ou du runtime manquants (vue Inférence → STOCKAGE)'; if (isBusy()) return 'LLM occupé'; }
  return null;
}
function exNeeds(ex) {
  const n = [];
  if (ex.kind === 'llm' || ex.kind === 'tokenize') n.push(['LLM chargé', !!S.loaded]);
  if (ex.kind === 'bench') { const p = packById(activeId); n.push(['Fichiers du LLM présents', !!p && isComplete(p) && runtimeReady()]); }
  if (ex.kind === 'llm' && (ex.runs || []).some(r => r.rag)) n.push(['Encodeur chargé', !!E.loaded], ['Index compatible et non vide', !ragBlocker()]);
  if (ex.kind === 'embed') n.push(['Encodeur chargé', !!E.loaded]);
  if (ex.kind === 'tool') n.push(['Outils locaux (aucun modèle nécessaire)', true]);
  return n;
}

/* ---------------- Exécution ---------------- */
let tokReq = 0; const tokPending = new Map();
function tokenizeReq(text) {
  return new Promise((res, rej) => {
    if (!worker || !S.loaded) return rej(Error('aucun LLM chargé'));
    const req = ++tokReq; tokPending.set(req, {res, rej});
    worker.postMessage({type: 'tokenize', text, req});
    setTimeout(() => { if (tokPending.has(req)) { tokPending.delete(req); rej(Error('tokenizer : pas de réponse en 20 s')); } }, 20000);
  });
}
function exRunSnap(r, label) {
  const sm = runSummary(r), s0 = r.steps[0]?.sel;
  return {label, text: r.text, ids: r.outIds.slice(), n: r.outIds.length, end: r.end, prompt: r.promptIds.length, gen: r.gen ? genText(r.gen) : '—', seed: r.gen?.seed ?? null,
    ttft: sm.ttft, preMs: sm.preMs, decMed: sm.fwd ? sm.fwd.med : null, decRate: sm.dec, device: S.device?.used || 'wasm',
    kvT: r.kvLog.filter(k => k.phase === 'decode' || k === r.kvLog[0]).map(k => k.T), kvObs: r.kv ? r.kv.bytes : null, kvEst: r.kvPositions ? kvEstimate(r.kvPositions, dtypeBytes(r.kv?.dtype)) : null, kvLoc: r.kv?.loc || 'cpu',
    sel0: s0 ? {nKeep: s0.nKeep, V: s0.V, p: s0.chosen?.pFinal ?? null, top: s0.top?.[0]?.pRaw ?? null} : null,
    rag: r.rag && r.rag.composed ? {docs: [...new Set(r.rag.cand.filter(c => c.state === 'injecté').map(c => c.doc))], used: r.rag.composed.used, budget: r.rag.composed.budget} : null};
}
function exLLM(ex, run, i) {
  return new Promise(async (res, rej) => {
    const G = {...EX_BASE, ...(ex.gen || {}), ...(run.gen || {})};
    const text = run.text ?? exInput(ex);
    $('prompt').value = text;
    EXS.live = {i, label: run.label || 'run ' + (i + 1)};
    const ok = await startRun({text, gen: G, seed: G.sample ? (G.seed ?? null) : null, rag: !!run.rag, tools: false, exercise: true, onEnd: r => res(r)});
    if (!ok) rej(Error('run refusé : ' + $('hint').textContent));
  });
}
async function exRun() {
  const ex = curEx(), why = exBlocker(ex);
  if (why) { exHint('Impossible de lancer : ' + why + '.', 'err'); return; }
  const P = exProg(ex.id);
  EXS.running = true; EXS.abort = false;
  const o = {id: ex.id, t: new Date().toISOString(), nexus: VERSION, device: S.device?.used || null, model: S.loaded ? packById(S.loaded)?.name : null, input: exInput(ex), runs: [], tok: null, emb: null, tool: null, bench: null, plainTok: null, error: null};
  EXS.out[ex.id] = o; exHint('Exercice en cours…'); renderAll();
  try {
    if (ex.kind === 'llm') {
      for (let i = 0; i < ex.runs.length; i++) {
        if (EXS.abort) { o.error = 'arrêté'; break; }
        const r = await exLLM(ex, ex.runs[i], i);
        o.runs.push(exRunSnap(r, ex.runs[i].label || 'run ' + (i + 1)));
        if (r.end === 'refus' || r.end === 'erreur' || r.aborted) { o.error = 'run ' + (i + 1) + ' : ' + r.end; break; }
        renderEx();
      }
      if (ex.criteria.some(c => c.type === 'template_overhead') && S.loaded && o.runs.length) o.plainTok = (await tokenizeReq(ex.runs[0].text ?? exInput(ex))).ids.length;
    } else if (ex.kind === 'tokenize') {
      o.tok = [];
      for (const line of exLines(ex)) { const d = await tokenizeReq(line); o.tok.push({text: line, ids: d.ids, pieces: d.pieces, back: d.back}); }
    } else if (ex.kind === 'embed') {
      const L = exLines(ex), V = await encEmbed(L, {role: 'query'});
      o.emb = {model: E.info?.name || '?', dim: V[0].vec.length, texts: L, cos: V.map(a => V.map(b => cosine(a.vec, b.vec)))};
    } else if (ex.kind === 'tool') {
      const c = await toolProcess(exInput(ex), 'exercice');
      o.tool = {state: c.state, name: c.name, args: c.args, result: c.result, error: c.error, stage: c.stage};
    } else if (ex.kind === 'bench') {
      o.bench = await gpuBench({prompt: exInput(ex), quiet: true});
      if (o.bench.aborted) o.error = 'banc interrompu : ' + o.bench.aborted;
    }
  } catch (e) { o.error = e.message || String(e); }
  EXS.live = null;
  o.crit = evalCriteria(ex, o); o.verdict = exVerdict(o.crit);
  P.attempts++; P.last = o.t; P.status = P.status === 'réussi' ? 'réussi' : o.verdict;
  P.result = {t: o.t, verdict: o.verdict, device: o.device, model: o.model, input: o.input, crit: o.crit.map(c => ({label: c.label, status: c.status, required: c.required, detail: c.detail}))};
  saveExProg(); EXS.running = false;
  exHint(o.verdict === 'réussi' ? 'Exercice réussi : tous les critères obligatoires sont vérifiés sur les données observées.' : o.verdict === 'échec' ? 'Écart avec le résultat attendu : voir le détail des critères.' : 'Certains critères n\'ont pas pu être évalués' + (o.error ? ' (' + o.error + ')' : '') + '.', o.verdict === 'réussi' ? '' : 'warn');
  if (S.view !== 'exercises') switchView('exercises');
  renderAll();
}
function exStop() {
  if (!EXS.running) return; EXS.abort = true;
  if (GB.running) GB.abort = true;
  if (S.phase === 'running') stopRun();
  exHint('Arrêt demandé : fin après l\'étape en cours.', 'warn');
}

/* ---------------- Rendu ---------------- */
const expTag = k => { const e = EX_EXP[k] || EX_EXP.mecanisme; return '<span class="exk ' + (k || 'mecanisme') + '" title="' + esc(e[1]) + '">' + e[0] + '</span>'; };
function renderExList() {
  const L = allEx(), done = L.filter(e => EXS.prog[e.id]?.status === 'réussi').length;
  $('exCatMeta').textContent = done + ' / ' + L.length + ' réussis';
  let mod = null, h = '';
  for (const e of [...L].sort((a, b) => (a.module ?? 99) - (b.module ?? 99))) {
    if (e.module !== mod) { mod = e.module; h += '<div class="exMod">' + (mod != null ? 'Module ' + mod : 'Sans module') + '</div>'; }
    const st = EXS.prog[e.id]?.status || 'jamais', v = VERDICT[st] || VERDICT.jamais;
    h += '<div class="exItem' + (e.id === EXS.sel ? ' sel' : '') + '" data-ex="' + esc(e.id) + '" role="button" tabindex="0"><span class="exSt ' + v[1] + '">' + (st === 'réussi' ? '✓' : st === 'échec' ? '✗' : st === 'incomplet' ? '◐' : '○') + '</span><span>' + esc(e.title) + '</span><small>' + (EX_KINDS[e.kind] || e.kind) + (BUILTIN_EX.includes(e) ? '' : ' · perso') + '</small></div>';
  }
  $('exList').innerHTML = h;
  document.querySelectorAll('.exItem').forEach(b => { const go = () => { if (EXS.running) return; EXS.sel = b.dataset.ex; saveExProg(); renderEx(); }; b.onclick = go; b.onkeydown = ev => { if (ev.key === 'Enter') go(); }; });
}
function genChips(ex) {
  if (ex.kind !== 'llm') return '';
  return '<div class="exChips">' + ex.runs.map((r, i) => { const G = runGen(null, {...EX_BASE, ...(ex.gen || {}), ...(r.gen || {})}); if (G.sample && (r.gen?.seed ?? ex.gen?.seed) == null) G.seed = null; return '<span class="chip ctx" title="Réglages imposés pour ce run">' + (i + 1) + '. ' + esc(r.label || 'run') + ' · ' + esc(genText(G).replace(/ · graine null/, ' · graine auto')) + (r.rag ? ' · RAG' : '') + (r.text ? ' · texte imposé' : '') + '</span>'; }).join('') + '</div>';
}
function renderExCard() {
  const ex = curEx(), P = EXS.prog[ex.id] || {}, busy = EXS.running;
  $('exCardMeta').textContent = (ex.module != null ? 'module ' + ex.module + ' · ' : '') + (EX_KINDS[ex.kind] || ex.kind) + (BUILTIN_EX.includes(ex) ? ' · intégré' : ' · personnel');
  const needs = exNeeds(ex);
  const lines = ex.kind === 'tokenize' || ex.kind === 'embed';
  $('exBody').innerHTML = '<h3 class="exTitle">' + esc(ex.title) + '</h3>' +
    '<p><b>Objectif.</b> ' + esc(ex.objective || '') + '</p><p><b>Consigne.</b> ' + esc(ex.instructions || '') + '</p>' + genChips(ex) +
    (needs.length ? '<div class="exNeeds">' + needs.map(([n, ok]) => '<span class="' + (ok ? 'ok' : 'ko') + '">' + (ok ? '✓' : '✗') + ' ' + esc(n) + '</span>').join('') + '</div>' : '') +
    '<label class="exLab">' + (ex.kind === 'tool' ? 'Votre appel d\'outil' : lines ? 'Vos textes (une ligne par texte)' : ex.kind === 'bench' ? 'Demande utilisée par le banc' : 'Votre consigne au modèle') + (ex.input?.editable ? '' : ' (imposée)') + '</label>' +
    '<textarea id="exInput" spellcheck="false" ' + (ex.input?.editable && !busy ? '' : 'readonly') + '>' + esc(exInput(ex)) + '</textarea>' +
    (ex.input?.editable && P.input != null && P.input !== ex.input.text ? '<button id="exReset" class="mini">↺ texte d\'origine</button>' : '') +
    '<label class="exLab">Votre prédiction, avant de lancer</label><textarea id="exPred" spellcheck="false" placeholder="Ce que vous pensez observer…">' + esc(P.pred || '') + '</textarea>';
  const inp = $('exInput');
  inp.oninput = () => { exProg(ex.id).input = inp.value; saveExProg(); };
  inp.onchange = () => renderEx();
  $('exPred').oninput = () => { exProg(ex.id).pred = $('exPred').value; saveExProg(); };
  if ($('exReset')) $('exReset').onclick = () => { exProg(ex.id).input = null; saveExProg(); renderEx(); };
}
function outBlock(o, ex) {
  if (ex.kind === 'llm') {
    const L = EXS.live;
    const runs = o.runs.map((r, i) => '<div class="exRun"><b>' + (i + 1) + '. ' + esc(r.label) + '</b> <small>' + esc(r.gen) + ' · ' + r.prompt + ' IDs de prompt · ' + r.n + ' générés · fin « ' + esc(r.end) + ' » · ' + devName(r.device) + (r.ttft != null ? ' · TTFT ' + fmt(r.ttft, 0) + ' ms ' : ' ') + T.obs + '</small><div class="out">' + esc(r.text) + '</div>' + (r.rag ? '<small>RAG : ' + esc(r.rag.docs.join(', ') || 'aucun passage') + ' · ' + r.rag.used + ' / ' + r.rag.budget + ' tokens</small>' : '') + '</div>').join('');
    const live = L && R && EXS.running ? '<div class="exRun live"><b>' + (L.i + 1) + '. ' + esc(L.label) + ' · en cours</b> <small>' + R.outIds.length + ' IDs</small><div class="out">' + esc(R.text) + '</div></div>' : '';
    return runs + live;
  }
  if (ex.kind === 'tokenize' && o.tok) return o.tok.map((t, i) => '<div class="exRun"><b>' + (i + 1) + '. « ' + esc(t.text) + ' »</b> <small>' + t.ids.length + ' tokens ' + T.obs + '</small><div class="toks">' + t.ids.map((id, k) => '<span class="chip ctx" title="ID ' + id + '">' + esc(showPiece(t.pieces[k])) + '<small>' + id + '</small></span>').join('') + '</div></div>').join('');
  if (ex.kind === 'embed' && o.emb) { const m = o.emb.cos; return '<div class="exRun"><b>Similarité cosinus</b> <small>' + esc(o.emb.model) + ' · ' + o.emb.dim + ' dimensions ' + T.obs + '</small><table class="abT exCos"><tr><th></th>' + m.map((_, j) => '<th>' + (j + 1) + '</th>').join('') + '</tr>' + m.map((row, i) => '<tr><th title="' + esc(o.emb.texts[i]) + '">' + (i + 1) + '</th>' + row.map((v, j) => '<td class="num">' + (i === j ? '—' : fmt(v, 3)) + '</td>').join('') + '</tr>').join('') + '</table></div>'; }
  if (ex.kind === 'tool' && o.tool) return '<div class="exRun"><b>Appel : ' + esc(o.tool.state) + '</b> <small>étape atteinte : ' + esc(o.tool.stage) + ' ' + T.obs + '</small><div class="out">' + esc(o.tool.name ? o.tool.name + '(' + JSON.stringify(o.tool.args) + ')' : '(aucun appel reconnu)') + (o.tool.state === 'exécuté' ? '\n→ ' + JSON.stringify(o.tool.result) : o.tool.error ? '\n→ ' + o.tool.error : '') + '</div></div>';
  if (ex.kind === 'bench' && o.bench) return benchTable(o.bench);
  if (ex.kind === 'bench' && GB.running) return '<div class="exRun live"><b>Banc en cours</b> <small>' + esc(GB.step || '') + '</small></div>';
  return '';
}
function renderExRes() {
  const ex = curEx(), o = EXS.out[ex.id], P = EXS.prog[ex.id];
  const res = o || (P?.result ? {stored: true, crit: P.result.crit, verdict: P.result.verdict, t: P.result.t, device: P.result.device} : null);
  $('exResMeta').textContent = res ? (res.stored ? 'dernier résultat enregistré · ' : '') + new Date(res.t).toLocaleString('fr-BE') + (res.device ? ' · ' + devName(res.device) : '') : 'pas encore lancé';
  let h = '<h4>Résultat attendu ' + expTag(ex.expected?.kind) + '</h4><p class="exExp">' + esc(ex.expected?.text || '—') + '</p>';
  if (o) h += '<h4>Obtenu</h4>' + outBlock(o, ex) + (o.error ? '<p class="exErr">' + esc(o.error) + '</p>' : '');
  else if (res) h += '<p class="mini">Sorties non conservées entre deux sessions : seul le résultat des critères est enregistré. Relancez pour revoir la sortie.</p>';
  const crit = o?.crit || res?.crit;
  if (crit) {
    const v = VERDICT[o ? o.verdict : res.verdict] || VERDICT.incomplet;
    h += '<h4>Comparaison <span class="exV ' + v[1] + '">' + v[0] + '</span></h4><table class="abT exCrit">' + crit.map(c => '<tr class="' + c.status + '"><td>' + (c.status === 'ok' ? '✓' : c.status === 'ko' ? '✗' : '◐') + '</td><td>' + esc(c.label) + (c.required ? '' : ' <small>(indicatif)</small>') + '</td><td><small>' + esc(c.detail) + '</small></td></tr>').join('') + '</table>' +
      '<p class="mini">✓ vérifié · ✗ écart · ◐ non évalué (donnée non observée). Seuls les critères obligatoires décident du verdict ; les critères indicatifs sont à interpréter.</p>';
  } else if (EXS.running) h += '<p class="mini">En cours…</p>';
  if (ex.questions?.length) {
    const A = EXS.prog[ex.id]?.answers || {};
    h += '<h4>Questions d\'observation</h4>' + ex.questions.map((q, i) => '<div class="exQ"><p>' + (i + 1) + '. ' + esc(q.q) + '</p><textarea data-qa="' + i + '" spellcheck="false" placeholder="Votre réponse">' + esc(A[i] || '') + '</textarea>' + (q.a ? '<details><summary>Corrigé</summary><p>' + esc(q.a) + '</p></details>' : '') + '</div>').join('');
  }
  const sc = $('exCmp').scrollTop; $('exCmp').innerHTML = h; $('exCmp').scrollTop = sc;
  document.querySelectorAll('[data-qa]').forEach(t => t.oninput = () => { exProg(ex.id).answers[t.dataset.qa] = t.value; saveExProg(); });
}
function renderEx() {
  if (!$('viewEx')) return;
  const ex = curEx();
  if (S.view === 'exercises') { renderExList(); if (!EXS.running || !document.activeElement || !$('exCard').contains(document.activeElement)) renderExCard(); renderExRes(); }
  $('exRun').disabled = EXS.running;
  $('exRun').title = exBlocker(ex) ? 'Prérequis : ' + exBlocker(ex) : 'Lancer l\'exercice avec les réglages imposés';
  $('exStop').disabled = !EXS.running;
  $('exDelete').disabled = EXS.running || BUILTIN_EX.includes(ex);
  $('exFromRun').disabled = EXS.running || !R || !R.end || !R.outIds.length;
  $('exImport').disabled = $('exFromRun').disabled && EXS.running;
}
function exLive() { if (S.view === 'exercises' && EXS.running) renderExRes(); }

/* ---------------- Création, import, export ---------------- */
function exFromRun() {
  if (!R || !R.end || !R.outIds.length || EXS.running) return;
  const G = R.gen || runGen();
  const id = 'perso-' + Date.now().toString(36);
  const ex = {id, module: null, title: 'Reproduire : ' + R.prompt.slice(0, 40) + (R.prompt.length > 40 ? '…' : ''), kind: 'llm',
    objective: 'Retrouver exactement la sortie du run n°' + R.no + ' (même demande, mêmes réglages, même graine).',
    instructions: 'Lancez sans rien changer : la sortie doit être identique. Puis modifiez la consigne et observez l\'écart.',
    input: {text: R.prompt, editable: true}, runs: [{label: 'run', gen: {max: G.max, sample: G.sample, temperature: G.temperature, top_k: G.top_k, top_p: G.top_p, penalty: G.penalty, ...(G.sample ? {seed: G.seed} : {})}, ...(R.rag ? {rag: true} : {})}],
    expected: {kind: 'mecanisme', text: R.text, note: 'Sortie du run n°' + R.no + ' (' + (R.model || '') + ', ' + devName(S.device?.used) + ', NEXUS ' + VERSION + '). Identique attendu sur la même machine et la même version.'},
    criteria: [{type: 'ids_equal', ids: R.outIds.slice(0, 2048)}, {type: 'exact', value: R.text, required: false}, {type: 'end_in', values: [R.end]}],
    questions: [], created: new Date().toISOString(), source: {nexus: VERSION, model: R.model, device: S.device?.used || 'wasm'}};
  EXS.user.push(ex); EXS.sel = id; saveExUser(); saveExProg();
  switchView('exercises'); exHint('Exercice créé depuis le run n°' + R.no + ' : résultat attendu = sa sortie exacte (' + R.outIds.length + ' IDs).'); renderAll();
}
function validateExercise(e, i) {
  const err = [], at = 'exercice ' + (i + 1) + (e && e.id ? ' (« ' + e.id + ' »)' : '');
  if (!e || typeof e !== 'object') return [at + ' : pas un objet'];
  if (typeof e.id !== 'string' || !/^[\w.-]{1,64}$/.test(e.id)) err.push(at + ' : id manquant ou invalide (lettres, chiffres, - _ .)');
  if (typeof e.title !== 'string' || !e.title.trim()) err.push(at + ' : titre manquant');
  if (!EX_KINDS[e.kind]) err.push(at + ' : type « ' + e.kind + ' » inconnu (' + Object.keys(EX_KINDS).join(', ') + ')');
  if (e.kind === 'llm' && (!Array.isArray(e.runs) || !e.runs.length || e.runs.length > 6)) err.push(at + ' : runs : 1 à 6 runs');
  if (e.kind === 'llm') for (const r of e.runs || []) { const g = r.gen || {}; if (g.max != null && !(Number.isInteger(g.max) && g.max >= 1 && g.max <= 512)) err.push(at + ' : max entre 1 et 512'); for (const k of Object.keys(g)) if (!['max', 'sample', 'temperature', 'top_k', 'top_p', 'penalty', 'seed'].includes(k)) err.push(at + ' : réglage inconnu « ' + k + ' »'); }
  if (!e.input || typeof e.input.text !== 'string') err.push(at + ' : input.text manquant');
  if (!Array.isArray(e.criteria) || !e.criteria.length) err.push(at + ' : au moins un critère');
  for (const c of e.criteria || []) if (!CRIT[c?.type]) err.push(at + ' : critère « ' + c?.type + ' » inconnu');
  if (e.expected && e.expected.kind && !EX_EXP[e.expected.kind]) err.push(at + ' : expected.kind doit être mecanisme, modele ou mesure');
  return err;
}
async function exImportFile(f) {
  let o; try { o = JSON.parse(await f.text()); } catch (e) { exHint('Import refusé : JSON illisible (' + e.message + ').', 'err'); return; }
  const list = o && o.format === EX_FORMAT ? o.exercises : null;
  if (!Array.isArray(list)) { exHint('Import refusé : fichier non reconnu (format « ' + EX_FORMAT + ' » attendu).', 'err'); return; }
  if (o.version !== EX_VERSION) { exHint('Import refusé : version ' + o.version + ' (attendu ' + EX_VERSION + ').', 'err'); return; }
  const errs = list.flatMap(validateExercise);
  if (errs.length) { popup('Import d\'exercices refusé', '<p>' + errs.length + ' erreur(s), rien n\'a été importé :</p><ul>' + errs.slice(0, 30).map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>'); exHint('Import refusé : ' + errs[0], 'err'); return; }
  let n = 0, rep = 0;
  for (const e of list) { if (BUILTIN_EX.some(b => b.id === e.id)) { e.id = e.id + '-import'; } const k = EXS.user.findIndex(u => u.id === e.id); if (k >= 0) { EXS.user[k] = e; rep++; } else { EXS.user.push(e); n++; } }
  EXS.sel = list[0].id; saveExUser(); saveExProg(); renderAll();
  exHint(n + ' exercice(s) importé(s)' + (rep ? ', ' + rep + ' remplacé(s)' : '') + ' depuis ' + f.name + '.');
}
function exExport() {
  const ex = curEx(), list = EXS.user.length ? EXS.user : [ex];
  download('nexus-exercices.json', {format: EX_FORMAT, version: EX_VERSION, nexus: VERSION, exported: new Date().toISOString(), exercises: list});
  exHint(list.length + ' exercice(s) exporté(s)' + (EXS.user.length ? ' (exercices personnels)' : ' (exercice affiché : aucun exercice personnel)') + '.');
}
function exResultsSheet() {
  return {format: 'nexus-exercise-results', version: 1, nexus: VERSION, created: new Date().toISOString(),
    environment: {llm: S.loaded ? packById(S.loaded)?.name : null, device: S.device || null, encoder: E.loaded ? E.info?.name : null},
    summary: {total: allEx().length, réussis: allEx().filter(e => EXS.prog[e.id]?.status === 'réussi').length},
    exercises: allEx().map(e => { const p = EXS.prog[e.id] || {}; return {id: e.id, module: e.module ?? null, title: e.title, status: p.status || 'jamais', attempts: p.attempts || 0, last: p.last || null, prediction: p.pred || '', answers: p.answers || {}, result: p.result || null}; })};
}
const exLearn = () => '<h4>Le principe</h4><ol><li><b>Consigne.</b> Vous écrivez ce que vous envoyez au moteur : une demande, des textes à tokeniser ou à encoder, un appel d\'outil.</li><li><b>Prédiction.</b> Notez ce que vous pensez observer : c\'est là qu\'on apprend.</li><li><b>Observation.</b> ▶ lance le vrai moteur avec les réglages imposés (affichés en tête). « Voir dans Inférence » ouvre le détail du dernier run.</li><li><b>Comparaison.</b> Chaque critère est vérifié sur des données observées : ✓ vérifié, ✗ écart, ◐ non évalué si la donnée manque. Rien n\'est jugé « à l\'œil ».</li></ol>' +
  '<h4>Trois sortes de résultats attendus</h4><ul><li>' + expTag('mecanisme') + ' vrai quel que soit le modèle (déterminisme, limites, cache, budget, schémas).</li><li>' + expTag('modele') + ' dépend des fichiers du modèle : indicatif. Les exercices intégrés n\'ont pas été vérifiés avec SmolLM2 réel.</li><li>' + expTag('mesure') + ' dépend de la machine : à observer, jamais garanti.</li></ul>' +
  '<h4>Vos propres exercices</h4><p>« ＋ Depuis le dernier run » crée un exercice dont le résultat attendu est la sortie exacte d\'un run (mêmes IDs). Le format <code>nexus-exercises</code> v1 s\'exporte et s\'importe : un formateur peut préparer une série et la donner aux apprenants. Les exercices, la progression, les prédictions et les réponses restent dans ce navigateur (ⓘ → Données).</p>' +
  '<h4>Types de critères</h4><p class="mini">' + Object.keys(CRIT).join(', ') + '</p>';

/* =====================================================================
   GPU — préférence de backend, informations d'adaptateur, banc CPU/GPU
   ===================================================================== */
let devPref = 'wasm';
try { const v = localStorage.getItem('nexus.device'); if (v === 'webgpu' || v === 'wasm') devPref = v; } catch {}
const saveDev = () => { try { localStorage.setItem('nexus.device', devPref); } catch {} };
const devSelDevice = () => { const v = document.getElementById('devSel')?.value; return v === 'webgpu' || v === 'wasm' ? v : devPref; };
const devName = d => d === 'webgpu' ? 'GPU · WebGPU' : 'CPU · WASM';
const adapterText = a => !a ? '—' : [a.vendor, a.architecture, a.description].filter(Boolean).join(' · ') + (a.fallback ? ' (adaptateur logiciel de repli)' : '') || 'sans description';
const GB = {running: false, abort: false, last: null, step: ''};
const waitUntil = (f, ms) => new Promise((res, rej) => { const t0 = performance.now(); const k = setInterval(() => { if (f()) { clearInterval(k); res(); } else if (performance.now() - t0 > ms) { clearInterval(k); rej(Error('délai dépassé (' + Math.round(ms / 1000) + ' s)')); } }, 50); });
function benchRun(prompt, max) {
  return new Promise(async (res, rej) => { const ok = await startRun({text: prompt, gen: {...EX_BASE, max}, rag: false, tools: false, exercise: true, onEnd: r => res(r)}); if (!ok) rej(Error('run refusé : ' + $('hint').textContent)); });
}
async function gpuBench({prompt = 'Explain how a relay works in three simple sentences.', max = 24, reps = 3, quiet = false} = {}) {
  const p = packById(activeId);
  if (GB.running || isBusy() || CIR.running || !p || !isComplete(p) || !runtimeReady()) throw Error('banc impossible : modèle occupé ou fichiers manquants');
  GB.running = true; GB.abort = false;
  const keep = devPref, wasLoaded = !!S.loaded;
  const B = {format: 'nexus-gpu-bench', version: 1, nexus: VERSION, created: new Date().toISOString(), model: p.name, prompt, max, reps, gen: 'greedy · max ' + max, dev: {}, sameIds: null, firstDiff: null, ratio: null, aborted: null};
  const step = t => { GB.step = t; if (!quiet) hint(t); log('Banc CPU/GPU · ' + t); renderEx(); };
  try {
    for (const dev of ['wasm', 'webgpu']) {
      if (GB.abort) { B.aborted = 'arrêt demandé'; break; }
      if (S.loaded) { unloadModel(); }
      const D = B.dev[dev] = {requested: dev, used: null, fallback: null, adapter: null, loadMs: null, warm: null, runs: [], det: null, error: null};
      step('chargement ' + devName(dev) + '…');
      devPref = dev; loadModel();
      try { await waitUntil(() => S.phase === 'ready' || S.phase === 'error' || S.phase === 'idle', 200000); } catch (e) { D.error = e.message; continue; }
      if (S.phase !== 'ready') { D.error = $('hint').textContent || 'erreur de chargement'; continue; }
      Object.assign(D, {used: S.device.used, fallback: S.device.fallback, adapter: S.device.adapter, loadMs: S.loadMs});
      for (let i = 0; i <= reps; i++) {
        if (GB.abort) { B.aborted = 'arrêt demandé'; break; }
        step(devName(D.used) + (i ? ' · run mesuré ' + i + ' / ' + reps : ' · run de chauffe'));
        const r = await benchRun(prompt, max); const sm = runSummary(r);
        const x = {ttft: sm.ttft, preMs: sm.preMs, decMed: sm.fwd ? sm.fwd.med : null, decRate: sm.dec, n: r.outIds.length, prompt: r.promptIds.length, ids: r.outIds.slice(), end: r.end};
        if (i === 0) D.warm = x; else D.runs.push(x);
      }
      if (D.runs.length) { D.det = D.runs.every(x => firstDiff(x.ids, D.runs[0].ids) < 0) && firstDiff(D.warm.ids, D.runs[0].ids) < 0; for (const k of ['ttft', 'preMs', 'decMed', 'decRate']) { const s = stats(D.runs.map(x => x[k]).filter(v => v != null)); D[k] = s ? {med: s.med, min: s.min, max: s.max, n: s.n} : null; } }
    }
  } catch (e) { B.aborted = e.message; }
  const C = B.dev.wasm, G = B.dev.webgpu;
  if (C?.runs.length && G?.runs.length && C.used === 'wasm' && G.used === 'webgpu') {
    const k = firstDiff(C.runs[0].ids, G.runs[0].ids); B.sameIds = k < 0; B.firstDiff = k;
    if (C.decRate && G.decRate) B.ratio = {decode: G.decRate.med / C.decRate.med, prefill: C.preMs.med / G.preMs.med, ttft: C.ttft.med / G.ttft.med};
  }
  GB.running = false; GB.last = B; GB.step = '';
  if (S.loaded) unloadModel();
  devPref = keep; saveDev();
  if (wasLoaded && !B.aborted) { loadModel(); try { await waitUntil(() => S.phase !== 'loading', 200000); } catch {} }
  if (!quiet) hint('Banc CPU/GPU terminé' + (B.aborted ? ' (' + B.aborted + ')' : '') + ' : ⚖ GPU pour le détail.');
  renderAll();
  return B;
}
const msCell = s => s ? fmt(s.med, 1) + ' ms <small>[' + fmt(s.min, 1) + ' – ' + fmt(s.max, 1) + ']</small> ' + T.obs : '— ' + T.nd;
function benchTable(B) {
  const C = B.dev.wasm || {}, G = B.dev.webgpu || {};
  const col = (D, f) => D.error ? '<span class="t nd">N.D.</span> <small>' + esc(D.error) + '</small>' : !D.runs?.length ? '—' : f(D);
  const row = (n, f) => '<tr><td>' + n + '</td><td>' + col(C, f) + '</td><td>' + col(G, f) + '</td></tr>';
  const soft = G.adapter?.fallback;
  return '<table class="abT exBench"><tr><th>' + esc(B.model) + ' · ' + esc(B.gen) + ' · ' + B.reps + ' runs mesurés (médiane [min – max])</th><th>CPU demandé</th><th>GPU demandé</th></tr>' +
    row('Backend réellement utilisé', D => devName(D.used) + ' ' + T.obs + (D.fallback ? '<br><small>repli : ' + esc(D.fallback) + '</small>' : '')) +
    row('Adaptateur', D => D.used === 'webgpu' ? esc(adapterText(D.adapter)) + ' ' + T.obs : '—') +
    row('Chargement', D => fmt(D.loadMs / 1000, 2) + ' s ' + T.obs) +
    row('TTFT', D => msCell(D.ttft)) + row('Passage prefill', D => msCell(D.preMs) + ' <small>' + D.runs[0].prompt + ' pos.</small>') + row('Passage decode (médiane)', D => msCell(D.decMed)) +
    row('Débit decode', D => D.decRate ? fmt(D.decRate.med, 2) + ' tok/s ' + T.obs : '—') +
    row('IDs identiques d\'un run à l\'autre', D => D.det ? 'oui' : 'non') +
    row('Mémoire du GPU', () => '<span class="t nd">N.D.</span> <small>aucune API</small>') + '</table>' +
    '<p>' + (B.sameIds == null ? 'Comparaison CPU/GPU impossible : un des deux backends n\'a pas tourné comme demandé.' : 'IDs CPU et GPU : <b>' + (B.sameIds ? 'identiques' : 'différents dès le pas ' + (B.firstDiff + 1)) + '</b>.') +
    (B.ratio ? ' Rapport GPU/CPU du débit decode : <b>× ' + fmt(B.ratio.decode, 2) + '</b> ; prefill : × ' + fmt(B.ratio.prefill, 2) + ' ; TTFT : × ' + fmt(B.ratio.ttft, 2) + ' ' + T.obs + ' <small>(rapports de médianes observées, cette machine, cette demande ; > 1 = GPU plus rapide)</small>' : '') + '</p>' +
    (soft ? '<p class="exErr">Adaptateur logiciel de repli (calcul WebGPU émulé sur le CPU) : ces chiffres ne disent rien d\'un vrai GPU.</p>' : '') + (B.aborted ? '<p class="exErr">Banc interrompu : ' + esc(B.aborted) + '</p>' : '');
}
function openBench() {
  const B = GB.last, p = packById(activeId), ok = !!p && isComplete(p) && runtimeReady();
  popup('CPU ou GPU ? Banc de mesure', '<p>Le banc décharge le modèle, le charge sur <b>CPU (WASM, 1 thread)</b> puis sur <b>GPU (WebGPU)</b>, fait un run de chauffe puis 3 runs mesurés par backend (glouton, 24 tokens, même demande), et compare uniquement des valeurs observées sur cette machine. Préférence actuelle : <b>' + devName(devPref) + '</b>.</p>' +
    '<p>WebGPU dans ce navigateur : ' + (navigator.gpu ? 'API présente' : 'API absente') + ' ' + T.obs + '.</p>' +
    (B ? benchTable(B) + '<p><button id="gbExport">⇣ Exporter le banc (JSON)</button></p>' : '<p class="mini">Aucun banc lancé dans cette session.</p>') +
    '<p><button id="gbGo" class="go" ' + (ok && !isBusy() && !GB.running && !CIR.running && !EXS.running ? '' : 'disabled') + '>▶ Lancer le banc</button> <small class="mini">' + (ok ? 'Prompt : celui de la vue Inférence.' : 'Fichiers du LLM ou du runtime manquants.') + '</small></p>' +
    '<h4>À retenir</h4><ul><li>Le GPU n\'accélère que s\'il a assez de travail parallèle : gros modèles, longs prompts. Un modèle de 135 M à un seul flux peut aller plus vite sur CPU.</li><li>Les IDs peuvent différer entre CPU et GPU : l\'ordre des additions flottantes change les arrondis, et un choix serré peut basculer.</li><li>La mémoire du GPU n\'est pas mesurable depuis une page web (N.D.). Le cache K/V reste sur le GPU : sa taille est calculée à partir des dimensions des tenseurs (EST).</li></ul>');
  if ($('gbGo')) $('gbGo').onclick = async () => { $('modal').close(); try { await gpuBench({prompt: $('prompt').value.trim() || undefined}); } catch (e) { hint(e.message, 'err'); } openBench(); };
  if ($('gbExport')) $('gbExport').onclick = () => download('nexus-banc-cpu-gpu.json', GB.last);
}
function renderDev() {
  const s = $('devSel'); if (!s) return;
  s.value = devPref; s.disabled = !!S.loaded || isBusy() || GB.running;
  s.title = S.loaded ? 'Calcul en cours de session : ' + devName(S.device?.used) + (S.device?.fallback ? ' (repli : ' + S.device.fallback + ')' : '') + '. Décharger pour changer.' : 'Backend du prochain chargement : CPU (WASM, 1 thread) ou GPU (WebGPU, repli automatique sur CPU si indisponible)';
  const b = $('btnBench'); if (b) b.disabled = isBusy() || GB.running || EXS.running;
}
