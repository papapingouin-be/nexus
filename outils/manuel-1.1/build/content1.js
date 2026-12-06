// Contenu : ouverture, mode d'emploi, parties 1 et 2
const L = require('./lib');
const { P, lead, small, kicker, H1, H2, H3, pb, steps, bullets, callout, table, figure, legend, exercise, chapter, COL, W, PROV } = L;

const VER_OK = 'E3F5EE', VER_PART = 'FDF1DE', VER_NO = 'FCEEEE';

function partOpener(n, title, promise, diag, chapters, color, prov) {
  return [L.pb(), kicker(`Partie ${n}`, color), H1(title), lead(promise),
    ...figure(diag, title, null, prov || PROV.ill),
    ...table(['Chapitre', 'Vous saurez…'], chapters, [3600, 6038])];
}

function intro() {
  return [
    kicker('Avant de commencer'), H1('Comment utiliser ce manuel'),
    lead('NEXUS est un laboratoire : un seul fichier HTML qui fait tourner un vrai petit modèle de langage sur votre ordinateur et montre chaque étape de son calcul. Ce manuel vous apprend à vous en servir, en faisant.'),
    H2('À qui s’adresse-t-il ?'),
    P('À toute personne qui veut comprendre ce qui se passe **réellement** dans une IA générative : étudiants, formateurs, développeurs, curieux exigeants. Aucune installation n’est demandée au-delà d’un navigateur Chrome ou Edge. Un goût pour l’expérimentation suffit ; les notions mathématiques sont introduites quand on en a besoin, avec un exemple travaillé.'),
    H2('Ce que vous saurez faire à la fin'),
    ...bullets([
      'Charger un modèle local et lire chaque valeur affichée avec son statut (observée, estimée, illustrative, non disponible).',
      'Expliquer comment une phrase devient une suite de nombres, traverse un transformeur et ressort mot par mot.',
      'Régler une génération (température, top-k, top-p, pénalité, graine) et prévoir l’effet de chaque réglage.',
      'Mesurer une IA honnêtement : délai du premier token, débit, mémoire, CPU contre GPU.',
      'Construire une recherche sémantique et un RAG sur vos propres documents, et juger ce qu’il apporte.',
      'Laisser un modèle demander un outil sans jamais exécuter son code, puis assembler un circuit traçable.',
    ]),
    H2('Une progression en cinq niveaux'),
    P('Le manuel suit une progression **évolutive** : chaque niveau s’appuie sur le précédent et ajoute une seule idée neuve à la fois. Les 17 exercices intégrés à NEXUS jalonnent le parcours ; vous les retrouvez dans le chapitre où ils prennent leur sens.'),
    ...figure('d-01-progression.jpg', 'La progression du manuel', 'cinq niveaux, quinze chapitres, du premier clic au projet évalué.', PROV.ill),
    H2('Le rythme de chaque chapitre'),
    P('Tous les chapitres ont la même structure, pour que vous sachiez toujours où vous en êtes :'),
    ...table(['Bloc', 'À quoi il sert'], [
      ['**Ouverture**', 'Ce que vous allez apprendre, la durée, les prérequis et la vue NEXUS utilisée.'],
      ['**Le principe**', 'L’idée en quelques paragraphes, avec un schéma. Juste ce qu’il faut pour agir.'],
      ['**Pas à pas**', 'Des étapes numérotées dans NEXUS. Après chaque étape importante, une flèche → décrit ce que vous devez voir.'],
      ['**Observer**', 'Une capture annotée : chaque repère numéroté renvoie à une ligne de la légende.'],
      ['**Exercice NEXUS**', 'Une fiche d’exercice à lancer dans la vue Exercices : prédiction, résultat attendu, critères, statut de vérification, corrigé.'],
      ['**À retenir**', 'Deux ou trois phrases à garder. Si vous ne devez relire qu’un bloc, relisez celui-là.'],
    ], [2400, 7238]),
    H2('La méthode : prédire, observer, comparer, expliquer'),
    P('Les exercices suivent une méthode éprouvée en didactique des sciences. Vous écrivez **d’abord** ce que vous pensez observer, puis vous lancez le vrai moteur, puis NEXUS compare critère par critère, et enfin vous expliquez l’écart. Une prédiction fausse n’est pas un échec : c’est souvent le moment où l’on comprend.'),
    ...figure('d-10-exercice.jpg', 'La boucle d’apprentissage des exercices', null, PROV.ill),
    H2('Conventions de lecture'),
    ...table(['Convention', 'Signification'], [
      ['**▶ Générer**', 'Un bouton ou un libellé de l’interface, écrit tel qu’il apparaît à l’écran.'],
      ['`config.json`', 'Un nom de fichier, une valeur à saisir ou un extrait de code.'],
      ['Vue **Inférence**', 'Un des sept onglets en haut de l’écran : Inférence, Embedding, Index, Outils, Circuits, Exercices, Téléchargement.'],
      ['ⓘ → **Traçabilité**', 'Un chemin : cliquer sur ⓘ, puis sur l’onglet Traçabilité.'],
      ['→ *résultat*', 'Ce que vous devez voir après une étape.'],
    ], [2600, 7038]),
    P('Les encadrés colorés ont chacun un rôle :'),
    ...callout('objectifs', ['Ouvre chaque chapitre : ce que vous saurez faire.'], 'Objectifs (bleu)'),
    ...callout('attention', ['Un piège fréquent ou une limite à connaître avant d’agir.'], 'Attention (orange)'),
    ...callout('nonverifie', ['Un comportement **attendu** d’après la documentation et le fonctionnement connu des modèles, mais **pas encore observé** avec SmolLM2 réel. Votre observation fait foi.'], 'Non vérifié (rouge)'),
    ...callout('retenir', ['La synthèse du chapitre.'], 'À retenir (violet)'),
  ];
}

function contrat() {
  return [
    pb(), kicker('Avant de commencer'), H1('La règle d’honnêteté des mesures'),
    lead('NEXUS ne fabrique aucune donnée. Chaque valeur affichée porte un statut, et ce manuel applique la même règle à chacune de ses phrases.'),
    ...figure('d-02-contrat.jpg', 'Le contrat de mesure', 'les quatre statuts, tels qu’ils apparaissent en petites étiquettes à côté des valeurs.', PROV.ill),
    ...table(['Statut', 'Sens', 'Exemples dans NEXUS'], [
      ['[OBS]', 'Observée : lue ou mesurée pendant l’exécution.', 'IDs des tokens, mémoire WASM, temps du premier token, probabilités.'],
      ['[EST]', 'Estimée : calculée par une formule dont les hypothèses sont affichées.', 'Nombre de paramètres, taille du cache K/V sur GPU.'],
      ['[ILL]', 'Illustrative : schéma ou exemple pédagogique.', 'Matrice 3×3 de l’animation, schémas de ce manuel.'],
      ['[N.D.]', 'Non disponible : le moteur ou le navigateur ne l’expose pas. Jamais affichée comme zéro.', 'Activations internes, mémoire du GPU, mémoire système.'],
    ], [1300, 4300, 4038]),
    P('Le bouton **Contrat de mesure**, en haut à droite de l’écran, rappelle ces définitions à tout moment.'),
    ...figure('s-02-contrat.jpg', 'La fenêtre « Contrat de mesure »', null, PROV.vide),
    H2('Trois sortes de résultats attendus'),
    P('Dans la vue Exercices, chaque résultat attendu dit de quel type il est. C’est la clé pour interpréter un écart :'),
    ...table(['Type', 'Ce que cela veut dire', 'Comment réagir à un écart'], [
      ['[MÉCANISME]', 'Vrai quel que soit le modèle : déterminisme, limites, cache, budget de tokens. Vérifiable partout.', 'Un écart signale un problème réel : relisez les réglages imposés, puis signalez-le.'],
      ['[MODÈLE]', 'Dépend des fichiers du modèle (tokenizer, poids). Indicatif, **non vérifié sur SmolLM2 réel**.', 'Un écart est une information sur le modèle, pas une erreur de votre part. Notez-le.'],
      ['[MESURE]', 'Dépend de la machine et du moment. À observer, jamais garanti.', 'Répétez la mesure, donnez la médiane et les conditions.'],
    ], [1600, 4200, 3838]),
    H2('Ce qui a été vérifié, et ce qui ne l’a pas été'),
    P('NEXUS 1.1 a passé sa recette automatique (17 contrôles réussis, aucun échec, plus 170 contrôles de non-régression des versions précédentes). Mais l’environnement de recette n’avait pas accès à Hugging Face : le vrai SmolLM2 n’a donc pas pu y tourner.'),
    ...table(['Élément', 'Statut', 'Détail'], [
      ['Mécanismes (IDs, graine, cache, budget, outils, circuits)', '[VÉRIFIÉ]', 'Avec un **pack de test à poids aléatoires** placé sous les noms de SmolLM2, dans Chrome, hors ligne, avec les vrais workers.'],
      ['Encodeur MiniLM-L6 v2 et RAG (recherche, budget, sources)', '[VÉRIFIÉ]', 'MiniLM réel (FP32), corpus `corpus-rag`.'],
      ['Chemin de calcul WebGPU', '[PARTIEL]', 'Uniquement sur l’adaptateur logiciel SwiftShader. Aucun gain de vitesse n’est établi.'],
      ['SmolLM2-135M réel (textes, exercices MODÈLE)', '[NON VÉRIFIÉ]', 'Non exécuté en recette. À valider sur votre machine.'],
      ['E5-small réel, MiniLM INT8, GPU matériel', '[NON VÉRIFIÉ]', 'Non exécutés.'],
    ], [3500, 1500, 4638]),
    ...callout('attention', [
      'Toutes les captures de ce manuel ont été refaites sur NEXUS 1.1 avec ce **pack de test**. Le texte généré y est donc **illisible par construction** (des fragments comme « Bonjour�HW�circuit »), et la carte du modèle indique 2 couches, une dimension de 64 et un vocabulaire de 466 tokens.',
      'Avec SmolLM2 réel, vous verrez des phrases en anglais et une architecture de 30 couches, dimension 576, vocabulaire 49 152 (valeurs du `config.json` public de SmolLM2, à vérifier dans votre carte du modèle). Les durées, débits et tailles mémoire visibles sur les captures sont ceux du pack de test sur la machine de recette : **ne les comparez pas** aux vôtres.',
    ], 'À propos des captures'),
    ...callout('retenir', ['Un chiffre sans statut ni conditions ne vaut rien. Dans vos réponses d’exercice, citez toujours le statut (OBS, EST, ILL, N.D.) et les conditions (machine, version, réglages, graine).']),
  ];
}

function partie1() {
  return [
    ...partOpener(1, 'Démarrer', 'Installer NEXUS, charger un modèle, vous repérer dans l’écran et lancer une première génération. À la fin de cette partie, vous savez faire tourner une IA sur votre machine, sans internet.', 's-01-demarrage.jpg', [
      ['1 · Installer et charger un modèle', 'récupérer les fichiers une fois, puis charger SmolLM2 hors ligne'],
      ['2 · Se repérer dans l’écran', 'nommer chaque zone de la vue Inférence et ouvrir les inspecteurs'],
      ['3 · Première génération', 'écrire une consigne, la lancer, l’arrêter, la reprendre'],
    ], COL.teal, PROV.vide),

    // ---------- Chapitre 1
    ...chapter(1, 'Niveau 1 · Démarrer', 'Installer NEXUS et charger un modèle', 'Une IA locale, ce sont des fichiers de poids et un moteur qui calcule. Vous allez les réunir une seule fois, puis tout fonctionnera hors ligne.', [['Durée', '30 min'], ['Prérequis', 'Chrome ou Edge'], ['Vues', 'Téléchargement, Inférence'], ['Exercice', 'aucun']]),
    ...callout('objectifs', [[ 'Savoir de quels fichiers un modèle de langage est fait.', 'Télécharger le moteur et SmolLM2 avec contrôle des tailles.', 'Charger le modèle sur CPU (ou GPU) et lire sa carte d’identité.' ]]),
    H2('Le principe'),
    P('**Un modèle, ce sont des fichiers.** SmolLM2-135M-Instruct tient dans cinq fichiers : la configuration (`config.json`), le vocabulaire et ses règles de découpage (`tokenizer.json`, `tokenizer_config.json`), les réglages de génération (`generation_config.json`) et les poids, c’est-à-dire les paramètres appris (`onnx/model_q4.onnx`).'),
    P('**Un moteur, c’est le programme qui calcule.** NEXUS utilise Transformers.js 3.8.1 et ONNX Runtime Web. Le calcul se fait dans votre navigateur, sur le processeur (CPU, en WebAssembly, un seul fil) ou, au choix, sur la carte graphique (WebGPU). Il tourne dans un Worker, un fil séparé de la page, pour que l’affichage reste fluide.'),
    P('**q4** signifie que les poids sont stockés sur environ 4 bits au lieu de 32 : c’est la quantification, qui réduit la taille du fichier au prix d’un peu de précision. **Instruct** signifie que le modèle a été entraîné en plus pour suivre des consignes.'),
    ...table(['Élément', 'Fichiers', 'Taille'], [
      ['Moteur Transformers.js 3.8.1', '`transformers.min.js`, `ort-wasm-simd-threaded.jsep.mjs`, `ort-wasm-simd-threaded.jsep.wasm`', '≈ 22 Mo [OBS] (fichiers 3.8.1)'],
      ['SmolLM2-135M-Instruct (q4)', '`config.json`, `tokenizer.json`, `tokenizer_config.json`, `generation_config.json`, `onnx/model_q4.onnx`', 'affichée par la vue Téléchargement'],
      ['Encodeur (facultatif, chapitre 9)', 'MiniLM-L6 v2 ou E5-small : `config.json`, `tokenizer.json`, `tokenizer_config.json`, `onnx/model_quantized.onnx` ou `model.onnx`', 'MiniLM : 23 Mo en INT8, 90 Mo en FP32'],
    ], [2600, 4700, 2338]),
    H2('Pas à pas'),
    H3('Récupérer les fichiers (une seule fois)'),
    ...steps([
      ['Ouvrez `nexus-v1.1.html` dans Chrome ou Edge, directement depuis le disque (double-clic).', 'L’en-tête affiche NEXUS 1.1, le témoin indique VEILLE.'],
      ['Cliquez sur la vue **Téléchargement**.', 'Le catalogue liste SmolLM2 135M (référence), Transformers.js 3.8.1, et des modèles marqués « non vérifié ».'],
      ['Cliquez **▱ Choisir le dossier (lecture/écriture)** et désignez un dossier vide de votre disque.', null],
      ['Sélectionnez SmolLM2 135M · Q4 puis **⇣ Télécharger les manquants**. Faites de même pour Transformers.js 3.8.1.', 'Chaque fichier passe à « présent » une fois sa taille exacte contrôlée. C’est le seul moment où NEXUS utilise le réseau.'],
    ]),
    ...figure('s-04-telechargement.jpg', 'La vue Téléchargement', 'catalogue à gauche, fichiers du pack au centre, stockage local à droite.', PROV.vide),
    H3('Charger le modèle'),
    ...steps([
      ['Revenez à la vue **Inférence**. Dans le cadre STOCKAGE, cliquez **Gérer** puis importez le dossier (ou les fichiers).', 'Le cadre indique « Fichiers importés », SmolLM2 et Runtime 3.8.1 « complet ».'],
      ['Choisissez **CPU** (recommandé pour commencer) ou **GPU** dans le sélecteur à droite de Gérer.', 'Le choix se fait avant le chargement. Si WebGPU manque, NEXUS repasse sur CPU et le dit.'],
      ['Cliquez **Charger**.', 'Le témoin passe à PRÊT, la mémoire WASM se remplit dans le cadre RAM, la carte du modèle affiche couches, dimension, vocabulaire et fenêtre de contexte, lus dans config.json [OBS].'],
    ]),
    ...figure('f-pret.jpg', 'Session prête', 'le modèle est chargé, rien n’a encore été généré.', PROV.pack),
    ...legend([
      ['1', 'STOCKAGE', 'Fichiers importés et état du chargement (« EN RAM complet »). **Décharger** libère la mémoire.'],
      ['2', 'Sélecteur CPU / GPU', 'Backend de calcul du LLM, à choisir avant **Charger**. Verrouillé pendant la session.'],
      ['3', 'Poids', 'Taille du fichier de poids [OBS] et nombre de paramètres calculé depuis la configuration [EST].'],
      ['4', 'Contexte', 'Positions occupées dans la fenêtre de contexte (0 / 4096 ici, valeur du pack de test).'],
      ['5', 'Bandeau du moteur', 'Backend utilisé et carte du modèle : nom, quantification, couches, dimension, vocabulaire.'],
    ]),
    ...callout('astuce', ['Coupez votre connexion internet puis rechargez NEXUS : le modèle se charge toujours. La recette l’a vérifié (zéro requête non locale). Rien de ce que vous tapez ne quitte votre machine.'], 'Testez la confidentialité'),
    ...callout('attention', ['« Charger » reste grisé tant que les **3 fichiers du moteur et les 5 fichiers du modèle** ne sont pas tous présents. Vérifiez le cadre STOCKAGE ou ouvrez **Gérer**.']),
    ...callout('retenir', ['Une IA locale = des fichiers de poids + un moteur. Ce que NEXUS affiche du modèle vient de ses fichiers, pas d’une fiche commerciale.']),

    // ---------- Chapitre 2
    ...chapter(2, 'Niveau 1 · Démarrer', 'Se repérer dans l’écran', 'La vue Inférence est un tableau de bord du calcul : chaque cadre correspond à une étape réelle. Apprenez à la lire une fois, vous la lirez partout.', [['Durée', '20 min'], ['Prérequis', 'chapitre 1'], ['Vue', 'Inférence'], ['Exercice', 'aucun']]),
    ...callout('objectifs', [['Nommer les zones de la vue Inférence.', 'Savoir où lire une valeur et son statut.', 'Ouvrir les inspecteurs et l’aide intégrée.']]),
    H2('Observer'),
    ...figure('f-inference.jpg', 'La vue Inférence après une génération', 'les repères numérotés sont expliqués dans le tableau ci-dessous.', PROV.pack),
    ...legend([
      ['1', 'Barre des vues', 'Inférence, Embedding, Index, Outils, Circuits, Exercices, Téléchargement.'],
      ['2', 'STOCKAGE', 'Fichiers du modèle et du moteur, Charger / Décharger, choix CPU ou GPU.'],
      ['3', 'RAM', 'Mémoire allouée par le moteur (WASM du worker) [OBS], poids, cache K/V, contexte, activations [N.D.].'],
      ['4', 'Entrée du passage', 'L’ID qui entre dans le réseau à ce pas, et sa position.'],
      ['5', 'Embedding', 'La ligne de la table d’embedding lue pour cet ID.'],
      ['6', 'Blocs', 'Attention causale puis MLP, répétés pour chaque couche. La matrice 3×3 est [ILL].'],
      ['7', 'Tête → logits', 'Un score par token du vocabulaire, durée du passage [OBS].'],
      ['8', 'Sélection', 'Les candidats, leur probabilité avant et après filtres, ceux qui sont exclus (barrés).'],
      ['9', 'ID choisi', 'Le token retenu, sa probabilité et son rang. Il rejoint le contexte et devient l’entrée du pas suivant.'],
      ['10', 'ENTRÉE', 'Votre demande, la barre RAG et la barre TOKENIZER (tokens et IDs du prompt).'],
      ['11', 'SORTIE', 'Le texte décodé, la raison de fin, et les compteurs : tokens, 1er token, prefill, decode, fin.'],
      ['12', 'Actions', '▶ Générer, ■ Arrêter, ⏵ Reprendre, ↺ Effacer, ○ RAG, ○ Outils, ⇄ Comparer.'],
      ['13', 'Inspecteurs', '⚖ GPU (banc CPU/GPU), ◷ Événements, ◫ Architecture, ⌁ Mesures.'],
      ['14', 'Statut', 'MOTEUR RÉEL · local et l’état du moteur : VEILLE, PRÊT, en cours, TERMINÉ.'],
    ]),
    H2('Les boutons de l’en-tête'),
    ...table(['Bouton', 'Rôle'], [
      ['**Contrat de mesure**', 'Rappel des statuts OBS, EST, ILL, N.D.'],
      ['**? Comprendre**', 'Explication sur place du trajet complet, du gabarit au décodeur, des deux sortes d’embeddings, de la graine, du RAG, des outils et des circuits.'],
      ['**⚙**', 'Paramètres de génération (chapitre 3 et 7).'],
      ['**ⓘ**', 'À propos : Guide (9 parcours), Données et mémoire, Traçabilité, Limites connues (annexes C à E).'],
    ], [2600, 7038]),
    ...figure('s-61-comprendre.jpg', 'Le panneau « ? Comprendre »', 'une explication de chaque étape, disponible à tout moment.', PROV.pack),
    ...figure('s-03-guide.jpg', 'ⓘ → Guide', 'les parcours guidés ; « Aller à la vue » ouvre directement l’écran concerné.', PROV.vide),
    ...callout('astuce', ['Les animations (paquets qui circulent entre les cadres) suivent les **événements réels** envoyés par le moteur. À haut débit, ils sont regroupés ; les compteurs, eux, restent exacts. Vous pouvez désactiver les animations dans ⚙.']),
    ...callout('retenir', ['La vue Inférence se lit de gauche à droite, comme le calcul : entrée, embedding, blocs, logits, sélection, ID choisi. Chaque valeur porte son statut.']),

    // ---------- Chapitre 3
    ...chapter(3, 'Niveau 1 · Démarrer', 'Votre première génération', 'Écrire une consigne, la lancer, l’arrêter et la reprendre. Vous allez voir qu’une réponse s’arrête toujours pour une raison précise.', [['Durée', '30 min'], ['Prérequis', 'chapitres 1 et 2'], ['Vue', 'Inférence, Exercices'], ['Exercice', 'n° 1']]),
    ...callout('objectifs', [['Lancer une génération et lire sa raison de fin.', 'Régler la longueur et le mode (glouton ou tirage).', 'Arrêter proprement et reprendre exactement au même endroit.']]),
    H2('Le principe'),
    P('Un modèle de langage ne fait qu’une chose : à partir d’un début de texte, il donne pour chaque token possible la probabilité qu’il vienne ensuite. NEXUS choisit un token, l’ajoute au texte, et recommence. La génération s’arrête dans trois cas : le modèle choisit le **token de fin** (EOS), la **limite** de tokens est atteinte, ou vous cliquez **■ Arrêter**.'),
    H2('Pas à pas'),
    ...steps([
      ['Dans la zone ENTRÉE, écrivez une demande en anglais, la langue principale de SmolLM2 : `Explain how a relay works in three simple sentences.`', null],
      ['Cliquez **▶ Générer** (ou Ctrl+Entrée).', 'Les paquets circulent de cadre en cadre ; le texte apparaît fragment par fragment dans SORTIE.'],
      ['Lisez la ligne de fin dans SORTIE et le compteur **fin**.', 'Soit « EOS » (le modèle s’est arrêté de lui-même), soit « limite » avec un lien ⏵ Reprendre pour continuer.'],
      ['Ouvrez **⚙** et repérez Mode, Tokens max, Température, Top-k, Top-p, Pénalité, Graine.', 'Ces valeurs sont figées au lancement de chaque run et rappelées sous la demande.'],
      ['Relancez avec Tokens max = 400, puis cliquez **■ Arrêter** au milieu.', 'NEXUS termine le pas en cours sans décharger le modèle.'],
      ['Cliquez **⏵ Reprendre**.', 'La génération continue exactement là où elle s’était arrêtée : mêmes IDs, nouveau prefill.'],
    ]),
    ...figure('s-13-reglages.jpg', 'Les paramètres de génération (⚙)', 'appliqués au prochain run ; « Valeurs par défaut » restaure les réglages d’origine.', PROV.pack),
    ...callout('nonverifie', ['Avec SmolLM2 réel, la réponse attendue est un court texte en anglais, plausible mais pas toujours exact : un modèle de 135 millions de paramètres se trompe souvent, surtout en français. NEXUS montre le **mécanisme**, pas une réponse fiable.']),
    ...exercise({ n: 1, where: 'Chapitre 3 · module 2 du cours', title: 'Votre première consigne', kind: 'MÉCANISME', id: 'm02-premiere-consigne', meta: 'génération · 40 tokens max · glouton',
      obj: 'Voir qu’une génération s’arrête soit par le token de fin, soit par la limite de tokens.',
      how: ['Vue **Exercices** → module 2 → **Votre première consigne**.', 'Gardez ou modifiez la consigne proposée : `Write one sentence about the sea.`', 'Écrivez votre prédiction, puis **▶ Lancer l’exercice**.'],
      pred: 'Comment la réponse se terminera-t-elle : par EOS ou par la limite ? En combien de tokens ?',
      exp: 'Au plus 40 tokens. Fin par EOS ou par la limite. Le contenu, lui, n’est pas jugé.',
      crit: '✓ nombre de tokens générés ≤ 40 · ✓ raison de fin ∈ {EOS, limite}',
      status: '[VÉRIFIÉ] en recette avec le pack de test (40 IDs, fin « limite »). Avec SmolLM2, la raison de fin dépendra du modèle : à observer.', statusFill: VER_OK,
      q: 'La réponse est-elle vraie ? Comment le sauriez-vous ?',
      a: 'NEXUS ne juge pas la vérité : il montre le mécanisme. Le modèle compose un texte plausible, pas une réponse vérifiée. Pour juger, il faut une source (chapitre 11, RAG).',
      tip: 'Le bouton est grisé ? Le LLM n’est pas chargé : vue Inférence → Charger.' }),
    ...callout('retenir', ['Une réponse est construite token par token et s’arrête pour une raison affichée : EOS, limite ou arrêt. **⏵ Reprendre** continue sur les mêmes IDs.']),
  ];
}

module.exports = { intro, contrat, partie1, partOpener, VER_OK, VER_PART, VER_NO };
