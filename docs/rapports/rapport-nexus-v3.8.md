# NEXUS 3.8 : un PDF ou une image se lit directement dans Embedding

- nexus-v3.8.html : SHA-256 c080228053faae6d…, 911 987 octets (base : nexus-v3.7.html, non modifiée).
- i18n-3.8/fr.json et en-GB.json : 12 clés ajoutées (NEXUS_LANG_ADDED « 3.8 »).
- recette-3.8/ : build38.py, recette38.js (19/19), recette37b.js (outils, 36/36), résultats Inférence (66/66), preuves/ (captures).
- Décision de Lo (carte de choix) : « Lire le PDF dans Embedding ».

| # | Point | État | Avant (3.7), texte exact | Après (3.8), texte exact | Capture |
|---|---|---|---|---|---|
| 1 | Clic sur PDF dans Embedding | **Fait** | Bouton « PDF (vue Index) » ; le clic fait `switchView('index')` : on quitte Embedding (vue après le clic : « index ») | Bouton « PDF » : le clic ouvre le choix d'un fichier (filtre « .pdf ») et on reste dans Embedding (vue après le clic : « embed ») | avant-3.7-apres-clic-pdf, apres-3.8-2-pdf-lu |
| 2 | Le texte du PDF entre dans la chaîne | **Fait** | — | « Textes à encoder » contient : « Station Borealis : le relais R17 coupe le chauffage a 22 degres. / Page 1 du guide de test NEXUS. / Page 2 : la serre Lumen est arrosee chaque matin a 6 h. » (découpage en paragraphes, puis en phrases ; 8 passages au plus, la limite de cette vue) | apres-3.8-2-pdf-lu |
| 3 | La source s'allume | **Fait** | « ● Texte saisi » toujours allumé | « ● PDF · texte.pdf » allumé, « Texte saisi » éteint. Ligne d'état : « texte.pdf lu : PDF · pdf.js 4.10.38 · 2 page(s) · 3 passage(s) sur 3 copiés dans « Textes à encoder » ». Overlay : « texte.pdf · source → textes ». | apres-3.8-2-pdf-lu |
| 4 | Image (OCR), même principe | **Fait** | « Images · OCR (vue Index) » → saut vers Index | « ● Image · scan.png » ; texte lu par OCR : « The relay R17 switches off the heater at 22 degrees in Station Borealis. » | apres-3.8-3-image-lue |
| 5 | Retour au texte tapé | **Fait** | — | Si on modifie le texte à la main, la source repasse à « ● Texte saisi ». « Exemples » fait de même. | |
| 6 | Outil non chargé | **Inchangé** | « PDF : outil non chargé » (grisé) → Téléchargement → Outils documentaires | Identique | apres-3.8-1-flux-avant-clic |

- « Fichiers texte · JSON (vue Index) » et « IndexedDB (vue Index) » mènent toujours à la vue Index : c'est là que les documents sont découpés et rangés dans l'index.
- Le nom du fichier est une donnée : il n'est jamais traduit (en anglais, « texte.pdf » reste « texte.pdf »).

## Contrôles
- 19/19 (lecture dans Embedding : ordinateur, téléphone 390 px, anglais), 36/36 (outils PDF et OCR), 66/66 (Inférence).
- Aucune erreur JavaScript, aucun chevauchement, aucune requête réseau pendant la lecture.

## Non vérifié
- Encodage des passages issus du PDF : il faut un encodeur chargé, impossible ici (Hugging Face bloqué). Le texte est bien placé dans « Textes à encoder », mais ▶ Encoder n'a pas été exécuté.
- PDF volumineux ou complexes (colonnes, tableaux) : seul un PDF de test simple a été lu. Seuls les 8 premiers passages entrent dans cette vue ; le PDF entier s'indexe dans la vue Index.
- Android, iOS : seulement l'émulation de Chrome.
