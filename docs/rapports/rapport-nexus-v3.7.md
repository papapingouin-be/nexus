# NEXUS 3.7 : outils documentaires PDF et OCR, avec preuves

- nexus-v3.7.html : SHA-256 51fc2bbbdeae3f35…, 907 161 octets (base : nexus-v3.6.html, non modifiée).
- i18n-3.7/fr.json et en-GB.json : 37 clés ajoutées (NEXUS_LANG_ADDED « 3.7 »).
- outils-3.7/ : les 7 fichiers des outils, pour un import manuel (« ＋ Importer les fichiers ») si jsDelivr est inaccessible. Ce sont les mêmes octets que ceux de jsDelivr : ils viennent des paquets npm.
- recette-3.7/ : build37.py, tools37.js (code ajouté), recette37.js, resultats.txt (36/36), resultats-inference.txt (Inférence 66/66), preuves/ (captures, extractions.json), documents-test/ (texte.pdf, scan.png, scan.pdf).

## Les outils
| Outil | Bibliothèque | Fichiers | Taille | Licence | Source |
|---|---|---|---|---|---|
| Extraction PDF | pdf.js 4.10.38 (Mozilla) | pdf.min.mjs, pdf.worker.min.mjs | 1,73 Mo | Apache-2.0 | cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38 |
| OCR, texte dans les images | Tesseract.js 5.1.1 + cœur 5.1.1 + données anglais et français (4.0.0_best_int) | tesseract.min.js, worker.min.js, tesseract-core-simd-lstm.wasm.js, eng.traineddata.gz, fra.traineddata.gz | 7,79 Mo | Apache-2.0 (tessdata : Apache-2.0) | cdn.jsdelivr.net/npm/… |

La taille exacte et le SHA-256 de chaque fichier sont inscrits dans la page et affichés avant le téléchargement.

## Les 6 contraintes, avec preuves
| # | Contrainte | État | Preuve (texte exact) | Capture |
|---|---|---|---|---|
| 1 | Optionnel, grisé tant que l'outil n'est pas chargé | **Fait** | Ouverture : « ● NON CHARGÉ » pour les deux outils. Embedding → Source : « PDF : outil non chargé » et « Images · OCR : outil non chargé » (grisés). Index : un PDF est refusé avec « outil PDF non chargé (Téléchargement → Outils documentaires) ». | 01, 02 |
| 2 | Téléchargement seulement sur clic ; taille, source et licence affichées avant | **Fait** | Avant tout clic : « Taille 1,73 Mo (2 fichiers) · Source cdn.jsdelivr.net (paquets npm) · Licence Apache-2.0 », puis chaque fichier avec sa taille, sa licence et « SHA-256 27fc2a057a00f92a… ». Bouton « ⇣ Télécharger · 1,73 Mo ». | 01 |
| 3 | Intégrité vérifiée avant activation ; fichiers locaux | **Fait** | Taille exacte et SHA-256 contrôlés pour chaque fichier. « Activer » n'apparaît qu'une fois tout vérifié. Fichier altéré d'un seul octet : « pdf.worker.min.mjs : empreinte SHA-256 différente de celle attendue », outil non activable. Rangement : dossier des modèles → outils/ (7 fichiers retrouvés sur disque). Sans dossier autorisé : en mémoire pour la session, et c'est affiché. | 05, 08 |
| 4 | Aucune requête réseau sans clic | **Fait** | Ouverture et parcours de 4 vues : 0 requête. Après les clics : exactement les 7 URL jsDelivr. Aucune requête pendant l'activation ni pendant l'OCR (le worker OCR refuse tout appel réseau). Import manuel : 0 requête. | |
| 5 | État visible avec progression réelle | **Fait** | États : non chargé · incomplet · téléchargement · vérification · vérifié · actif · erreur. Progression en octets reçus : « 190,42 Ko / 7,79 Mo · worker.min.js », anneau « 2 % ». | 04, 06, 03 |
| 6 | Preuves, contrôles, non vérifié | **Fait** | 36/36 (outils) et 66/66 (Inférence). Aucune erreur JavaScript, aucun chevauchement (Téléchargement et Embedding ; 1366, 1700, téléphone 390 px, anglais). | 09-* |

## Avant (3.6), texte exact
- Vue Téléchargement : pas de panneau d'outils.
- Un PDF ou une image dans Index : « extraction non disponible dans le navigateur pour « .pdf » (PDF, DOCX… exigent une bibliothèque non incluse) : convertir en texte ».
- Embedding → Source : « PDF / DOCX : non implémenté ». Zone RAG : « extraction PDF / OCR : non implémenté ».

## Après (3.7) : extraction réelle par le code de NEXUS (extractions.json)
- texte.pdf (2 pages) : « Station Borealis : le relais R17 coupe le chauffage a 22 degres. Page 1 du guide de test NEXUS. Page 2 : la serre Lumen est arrosee chaque matin a 6 h. » · « PDF · pdf.js 4.10.38 · 2 page(s) »
- scan.png : « The relay R17 switches off the heater at 22 degrees in Station Borealis. » · « OCR · Tesseract.js 5.1.1 · eng+fra · confiance 95 % »
- scan.pdf (une image, aucun texte) : même texte · « PDF · pdf.js 4.10.38 · 1 page(s) · 1 par OCR »
- Embedding → Source : « PDF (vue Index) », « Images · OCR (vue Index) ». Zone RAG : « extraction PDF / OCR : PDF actif · OCR actif ». DOCX reste « non implémenté ».

## Non vérifié
- **Téléchargement réel depuis jsDelivr** : jsDelivr est bloqué ici. Le clic réel aboutit proprement à « réseau inaccessible (Failed to fetch). Vérifier la connexion, ou importer les fichiers à la main » (capture 03), sans rien activer. Le parcours complet a été testé en servant **les mêmes octets** (paquets npm) à la place de jsDelivr. Les en-têtes réels de jsDelivr (CORS, compression) n'ont donc pas été observés.
- **Écriture dans un vrai dossier** : testée avec le système de fichiers privé du navigateur à la place du sélecteur de dossier (page servie en local), pas avec un dossier choisi à la main.
- **Indexation complète d'un PDF** (extraction → passages → vecteurs → IndexedDB) : il faut un encodeur chargé, ce qui est impossible ici. L'extraction elle-même est vérifiée.
- Android, iOS et autres navigateurs : seulement Chrome (bureau et téléphone émulé). Le cœur OCR exige WebAssembly SIMD (Chrome 91+, Safari 16.4+).
- La qualité de l'OCR sur de vrais documents (photos, scans de mauvaise qualité) n'a pas été mesurée : un seul texte imprimé net a été testé.
