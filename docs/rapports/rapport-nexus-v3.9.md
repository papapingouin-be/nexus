# NEXUS 3.9 : onglet Documents

**Fichier livré** : `nexus-v3.9.html`, 936 774 octets.
SHA-256 : `7f5aa71d3e951d96c802592966a3bf6565265fc551af82ae004dae09bc229ecc`.

**Base** : `nexus-v3.8.html`, qui n'a pas été modifiée. Le script `recette-3.9/build39.py` reconstruit la 3.9 à partir de la 3.8 par remplacements exacts.

**Demande de Lo** : « il faut un onglet pour traiter les documents et en faire des textes ; une fois dispo et traité dans l'onglet Documents, il devient sélectionnable dans Embedding ; fais ça pour toutes les sources ».

## 1. Explication simple

- **Nouvel onglet « Documents »**, placé entre Inférence et Embedding. Il transforme chaque source en texte. Il comporte quatre zones :
  - **Sources** : une tuile par type de source, avec son état.
  - **Liste des documents** : chaque document avec son état.
  - **Traitement** : quatre étapes, 1 Fichier → 2 Outil → 3 Texte → 4 Prêt.
  - **Texte extrait** et **Utilisation**.
- **États d'un document** :
  - ○ en attente
  - ◌ en cours
  - ● texte prêt
  - ✗ erreur, avec la raison et un bouton ↻ Réessayer.
- **Embedding** : la colonne SOURCE de la carte « Chaîne » liste les documents.
  - Un document « texte prêt » est cliquable. Le clic remplit « Textes à encoder » avec 8 passages au plus.
  - Les documents en attente, en cours ou en erreur sont grisés, avec leur état.

## 2. Fait / non fait

| # | Point | État | Preuve |
|---|---|---|---|
| 1 | Onglet « Documents », entre Inférence et Embedding | **fait** | A-01, `apres-3.9-onglets.png` |
| 2 | En-tête : même hauteur qu'en 3.8 malgré l'onglet en plus | **fait** | A-02 ; mesures ci-dessous |
| 3 | Toutes les sources ont une tuile (voir le tableau en 2.1) | **fait** | A-03, A-06 |
| 4 | Sources dont l'outil manque : grisées, « outil … non chargé » ; le clic mène à Téléchargement → Outils | **fait** | A-03, A-04 |
| 5 | DOCX : grisé et barré, « non implémenté » | **fait** (grisé) | A-03 |
| 6 | Les 4 états sont visibles, avec une légende et des compteurs | **fait** | B-01, B-03, C-08, C-09 |
| 7 | Traitement en 4 étapes ; l'étape en cours est allumée | **fait** | B-03, C-10 |
| 8 | ▶ Traiter (n en attente) et ■ Interrompre (arrêt après le document en cours) | **fait** | B-01, B-02 |
| 9 | Texte extrait affiché | **fait** | C-11 |
| 10 | Document prêt sélectionnable dans Embedding (bouton « Utiliser dans Embedding » et colonne SOURCE) | **fait** | D-01 à D-04 |
| 11 | Retirer un document ; texte modifié à la main → source « Texte saisi » | **fait** | D-06, D-07 |
| 12 | Sans erreur JavaScript, sans requête réseau, sans chevauchement (bureau, 390 px, anglais) | **fait** | D-05, D-09, D-10, C-12, E-01 à E-06 |

### 2.1 Les sources et leur outil

| Source | Outil | Condition |
|---|---|---|
| Texte collé | saisie | toujours active |
| Fichiers texte (.txt .md .csv .tsv .log .xml) | UTF-8 | toujours active |
| JSON | UTF-8 | toujours active |
| HTML | DOMParser | toujours active |
| PDF | pdf.js | outil PDF chargé |
| PDF scanné | pdf.js + OCR des pages sans texte | outils PDF et OCR chargés |
| Images | OCR (Tesseract) | outil OCR chargé |
| DOCX | aucun | non implémenté |

### 2.2 Ce qui change par rapport à la 3.8

En 3.8, Embedding lisait directement un PDF ou une image. **Cette lecture directe est retirée** : tout passe maintenant par l'onglet Documents.

Les deux contrôles 3.7 qui vérifiaient ces boutons échouent donc, comme attendu :

- O-04 et E-04 de `recette37b.js`, résultat 34/36.
- Ils sont remplacés par A-03, A-05 et A-06.

## 3. Texte exact avant / après

**Onglets**

- Avant (3.8) : `Inférence · Embedding · Index · Outils · Circuits · Exercices · Téléchargement`
- Après (3.9) : `Inférence · Documents · Embedding · Index · Outils · Circuits · Exercices · Téléchargement`

**Colonne SOURCE d'Embedding, avec les outils PDF et OCR actifs**

- Avant (3.8) : `● Texte saisi` · `Fichiers texte · JSON (vue Index)` · `PDF` · `Images · OCR` · `DOCX : non implémenté`
- Après (3.9), sans document : `● Texte saisi` · `Documents : aucun texte prêt`
- Après (3.9), avec 8 documents : `Texte saisi` · `▤ page.html` · `▤ scan.pdf` · `● texte.pdf` · `▤ scan.png` · `+ 4 autre(s) : onglet Documents` · `＋ Documents…`

**Ligne d'état d'Embedding**

- Après : `texte.pdf sélectionné (onglet Documents) : 3 passage(s) sur 3 copiés dans « Textes à encoder »`
- En anglais : `texte.pdf selected (Documents tab): 3 passage(s) out of 3 copied into “Texts to encode”`

**États observés pendant la recette**

| Moment | consigne.txt | notes.txt | vide.txt | data.json | page.html | scan.pdf |
|---|---|---|---|---|---|---|
| Après ■ Interrompre | ● texte prêt | ● texte prêt | ○ en attente | ○ en attente | ○ en attente | |
| Pendant le traitement | ● texte prêt | ● texte prêt | ✗ erreur | ● texte prêt | ◌ en cours | ○ en attente |

**Résultat de chaque type de source** (fichiers dans `recette-3.9/documents-test/` et `recette-3.8`)

| Fichier | État | Méthode |
|---|---|---|
| consigne.txt (collé) | prêt | texte collé |
| notes.txt | prêt | texte UTF-8 (File.text) |
| data.json | prêt | texte UTF-8 |
| page.html | prêt | HTML → texte, scripts et styles retirés |
| texte.pdf | prêt | PDF · pdf.js 4.10.38 · 2 page(s) |
| scan.pdf | prêt | PDF · pdf.js 4.10.38 · 1 page(s) · 1 par OCR |
| scan.png | prêt | OCR · Tesseract.js 5.1.1 · eng+fra · confiance 95 % |
| vide.txt | ✗ erreur | « aucun texte trouvé » |

Tous les textes de cette recette sont dans `recette-3.9/preuves/textes-avant-apres.json`.

## 4. Captures (`recette-3.9/preuves/`)

| Capture | Ce qu'elle montre |
|---|---|
| `avant-3.8-onglets.png`, `apres-3.9-onglets.png` | En-tête avant et après |
| `avant-3.8-embedding-source.png`, `apres-3.9-5b-embedding-chaine.png` | Carte Chaîne d'Embedding avant et après |
| `apres-3.9-1-documents-vide.png` | Onglet vide, outils non chargés |
| `apres-3.9-2-en-attente.png` | États après une interruption |
| `apres-3.9-3-en-cours.png` | État en cours, étape allumée |
| `apres-3.9-4-documents-traites.png` | 8 documents traités, traitement et texte du PDF |
| `apres-3.9-5-embedding-source.png` | Embedding avec texte.pdf sélectionné |
| `apres-3.9-tel-390-documents.png`, `apres-3.9-tel-390-embedding-chaine.png` | Téléphone, 390 px |
| `apres-3.9-en-GB-documents.png`, `apres-3.9-en-GB-embedding-chaine.png` | Anglais |

## 5. Contrôles

| Recette | Résultat | Fichier |
|---|---|---|
| `recette39.js` | **44/44** PASS | `resultats.txt` |
| Non-régression Inférence (`recette35.js`) | **66/66** | `resultats-inference.txt` |
| Outils 3.7 (`recette37b.js`) | **34/36** : les 2 échecs sont attendus (§ 2.2) | `resultats-outils.txt` |

**En-tête** : la hauteur du bouton « Contrat de mesure » est identique en 3.8 et en 3.9.

| Largeur | 3.8 | 3.9 |
|---|---|---|
| 1366 px | 42 px | 42 px |
| 1600 px | 26 px | 26 px |
| 1920 px | 26 px | 26 px |

Pour cela, les onglets sont un peu plus serrés entre 1000 et 1599 px.

**Téléphone, 390 px** :

- aucun chevauchement ;
- cibles tactiles ≥ 44 px ;
- pas de défilement horizontal ;
- la barre d'actions reste dans le flux, comme dans Embedding.

**Anglais** : aucun texte français dans l'onglet, hors contenu des fichiers. 55 clés ont été ajoutées (fr et en-GB, `i18n-3.9/`).

## 6. Non vérifié / limites

**Non vérifié**

- Encodage réel des passages : aucun encodeur n'est chargeable ici, Hugging Face est bloqué.
- Vrai téléphone (Android, iOS), et choix de fichiers à la main.
- PDF volumineux ou complexes.
- Interruption au milieu d'un long PDF : l'arrêt n'a lieu qu'à la fin du document en cours.

**Limites**

- Les documents restent dans la mémoire de la page : ils sont **perdus au rechargement**.
- L'onglet **Index** garde son propre import de fichiers : il n'est **pas relié** à l'onglet Documents en 3.9.
- HTML : les blocs sont collés sans espace (« Guide serreOuvrir… »). Ce comportement d'extraction existait déjà en 3.8 et n'est pas modifié.
- JSON : le texte brut est conservé, sans mise en forme.
- La lecture directe de la 3.8 (`embReadDoc`) reste dans le code mais n'est plus appelée.
