# NEXUS 3.12 : carte d'encodage en mode GPU, mécanisme CPU ⇄ GPU

**Fichier livré** : `nexus-v3.12.html`, 974 753 octets.
SHA-256 : `7eead1a6dcf5cb21d05a083601ddb4946c153b8b3e5205a9649d1da580f602ab`.

**Base** : `nexus-v3.11.html`, qui n'a pas été modifiée. Le script `recette-3.12/build312.py` reconstruit la 3.12 à partir de la 3.11 par remplacements exacts.

**Demande de Lo** : « la carte d'encodage en mode GPU est la même, il me semble qu'elle doit montrer un mécanisme différent ».

## 1. Fait / non fait

| # | Point | État | Preuve |
|---|---|---|---|
| 1 | En mode GPU, la carte montre un bloc « mécanisme » (voir 1.1) | **fait** | A-01, A-04 à A-08 |
| 2 | Nom de l'adaptateur WebGPU, et mention « adaptateur logiciel » quand c'en est un | **fait** | A-02 |
| 3 | Répartition du temps : barre proportionnelle et pourcentages, pour le texte sélectionné dans la matrice ; temps de chaque texte | **fait** | A-09, A-10, A-12 |
| 4 | Le transfert GPU → CPU est mesuré à part (voir 1.2) | **fait** | A-03, A-07 |
| 5 | Mode CPU : carte inchangée | **fait** : mêmes textes qu'en 3.11, chiffres mis à part | C-01 |
| 6 | GPU demandé mais indisponible : repli sur CPU, la carte garde l'affichage CPU | **fait** | C-04 |
| 7 | Sans erreur JavaScript, sans requête réseau, sans chevauchement ni contenu coupé (1366 × 900, 1366 × 768, 390 px, anglais) | **fait** | A-11, A-13, A-14, B-01 à B-03 |

### 1.1 Les 5 étapes du bloc « mécanisme »

| Étape | Où | Ce qui est fait | Mesure |
|---|---|---|---|
| ① | CPU | découpage en tokens + tenseurs int64 | temps mesuré |
| ② | CPU → GPU | envoi des tenseurs + lancement du calcul | temps mesuré ; taille des tenseurs d'entrée |
| ③ | GPU | 6 couches de l'encodeur (attention + MLP) | « non mesuré seul », car compris dans ② et ④ |
| ④ | GPU → CPU | attente de fin du calcul + copie du résultat | temps mesuré ; taille du résultat |
| ⑤ | CPU | pooling + normalisation L2 | temps mesuré |

### 1.2 Comment le transfert GPU → CPU est mesuré

- En mode GPU, la sortie de l'encodeur reste dans un tampon du GPU (`preferredOutputLocation: 'gpu-buffer'`).
- Le worker la lit ensuite avec `getData()` et chronomètre cette lecture : c'est l'étape ④.
- Les vecteurs restent identiques : écart maximal de 1,4 × 10⁻⁷ avec le CPU (C-02).

## 2. Texte exact avant / après (mode GPU, vrai MiniLM-L6 v2)

**Avant (3.11)** : `◆ GPU · ENCODEUR DOCUMENTAIRE · ONNX Runtime WebGPU | … | TOKENIZER | 10 IDs | … | ENCODEUR ×6 | …`

C'est la même suite d'étapes qu'en CPU. Aucune étape n'indique où elle tourne, et aucun transfert n'est montré.

**Après (3.12)** :

- `Adaptateur WebGPU : google · swiftshader · adaptateur logiciel : le CPU imite un GPU, les temps ne représentent pas un vrai GPU`
- `① CPU | découpage en tokens + tenseurs int64 | 2,3 ms | 10 IDs`
- `② CPU → GPU | envoi des tenseurs + lancement du calcul | 120 ms | 240 o (IDs, masque, types)`
- `③ GPU | 6 couches de l'encodeur (attention + MLP) | non mesuré seul | compris dans ② et ④`
- `④ GPU → CPU | attente de fin du calcul + copie du résultat | 3 453 ms | [1×10×384] float32 · 15,36 Ko`
- `⑤ CPU | pooling + normalisation L2 | 0,6 ms | 384 dim`
- `Répartition (texte 1) : ① 2,3 ms (0,1 %) · ② 120,3 ms (3,4 %) · ④ 3 452,8 ms (96,6 %) · ⑤ 0,6 ms (0 %) · total 3 576 ms OBS`
- `Par texte, ① · ② · ④ · ⑤ : n°1 2,3 · 120,3 · 3 452,8 · 0,6 ms ; n°2 0,3 · 25,3 · 1 184,7 · 0,4 ms ; n°3 0,1 · 36,5 · 1 052 · 0,3 ms · le 1er passage inclut la première exécution sur le GPU`

**Vérification des valeurs**

- Chaque temps affiché est égal à la mesure du worker pour ce texte : tok 2,30 ; fwd 120,3 ; dl 3 452,8 ; pool 0,60 ms.
- Les tailles sont calculées à partir des dimensions des tenseurs :
  - entrée : 3 tenseurs × 10 IDs × 8 octets = 240 o ;
  - sortie : 10 × 384 × 4 octets = 15 360 o.

**Anglais** : `WebGPU adapter: google · swiftshader · software adapter: the CPU imitates a GPU…`, `tensor upload + compute launch`, `wait for compute end + result copy`, `Split (text 1)`.

Tous les textes de cette recette sont dans `recette-3.12/preuves/textes-avant-apres.json`.

## 3. Le GPU est simulé ici

Ce conteneur n'a **pas de vrai GPU**. Le mode GPU a été testé avec l'adaptateur **logiciel** SwiftShader : Chrome lancé avec `--enable-unsafe-webgpu`, le CPU imite un GPU.

**Ce qui est vrai**
- Le mécanisme : la session WebGPU est créée, la sortie reste sur le GPU puis est copiée.
- Les tailles des transferts.
- L'égalité des vecteurs avec le CPU.

**Ce qui ne vaut que pour ce GPU simulé**
- Les temps : l'attente de 96,6 % du total est celle de SwiftShader.
- Sur un vrai GPU, la répartition sera différente. Elle n'est pas connue ici.

## 4. Captures (`recette-3.12/preuves/`)

| Capture | Ce qu'elle montre |
|---|---|
| `avant-3.11-carte-gpu.png`, `avant-3.11-embedding-gpu.png`, `avant-3.11-carte-cpu.png` | État avant |
| `apres-3.12-1-carte-gpu.png`, `apres-3.12-1b-embedding-gpu.png` | Mode GPU après |
| `apres-3.12-2-carte-cpu.png` | Mode CPU inchangé |
| `apres-3.12-bureau-1366x768-*.png`, `apres-3.12-en-GB-carte-gpu.png`, `apres-3.12-tel-390-carte-gpu.png` | Petit écran, anglais, téléphone |

## 5. Contrôles

| Recette | Résultat | Fichier |
|---|---|---|
| `recette312.js` | **28/28** PASS | `resultats.txt` |
| Non-régression Inférence | **66/66** | `resultats-inference.txt` |
| Recette 3.11 (chemin des flux, mode GPU, repli) | **29/29** | `resultats-3.11.txt` |
| RAG (recette 3.10) | **35/35** | `resultats-rag-3.10.txt` |

18 clés de langue ont été ajoutées (`i18n-3.12/`).

## 6. Non vérifié / limites

**Non vérifié**
- Un vrai GPU (ordinateur, Android, iOS) et sa répartition du temps.

**Limites**
- Le temps du calcul GPU seul n'est pas isolé : il est compris dans ② (lancement) et ④ (attente). Le mesurer exigerait des compteurs du GPU (« timestamp queries ») que l'environnement n'offre pas ici.
- Le temps de ② comprend aussi le travail de préparation de la bibliothèque (Transformers.js) avant l'envoi.
- En mode GPU, la carte d'encodage prend plus de hauteur et la zone « Textes à encoder » est plus petite.
- Sur un écran de 800 px de haut ou moins, les petites lignes sont masquées pour que rien ne soit coupé : tailles des transferts et temps par texte. Les temps des 5 étapes et la répartition restent affichés.
- La mémoire du GPU n'est pas mesurée.
