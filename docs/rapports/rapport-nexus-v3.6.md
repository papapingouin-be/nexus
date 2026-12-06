# NEXUS 3.6 : vue Embedding refaite, avec preuves

- nexus-v3.6.html : SHA-256 1b7d0556dd1b05a7…, 881 497 octets (base : nexus-v3.5.html, non modifiée).
- i18n-3.6/fr.json et en-GB.json : 22 clés ajoutées (NEXUS_LANG_ADDED « 3.6 »).
- Preuves : recette-3.6/preuves/ (captures « avant-3.5-… » et « apres-3.6-… », textes exacts dans textes.json), produites par recette-3.6/preuves36.js.
- Référence visuelle : onglet Inférence (même overlay, mêmes cadres, même traitement de la barre sur téléphone).
- Non-régression Inférence : recette35.js rejouée sur la 3.6, 66/66 (recette-3.6/resultats-inference.txt).
- Aucune erreur JavaScript, avant comme après (ordinateur, téléphone 390 px, anglais).

| # | Demande | État | Avant (3.5), texte exact | Après (3.6), texte exact | Capture |
|---|---|---|---|---|---|
| A1 | Titre Stockage lisible | **Fait** | « ▱ STOCKAGE · ENCODEURS » recouvert par « 0 o connus » (chevauchement détecté) | Titre entier, aucun chevauchement (cadre 270 px) | bureau-2-stockage |
| A2 | « lecture / hors session » remplacée par l'overlay | **Fait** | Colonne visible : « lecture / hors session » | Colonne absente. Overlay : « ÉCHANGES EN COURS / hors session / model.onnx · stockage → poids / config.json · stockage → RAM » | bureau-1-vide, bureau-5-overlay |
| A3 | Pooling en gris avant chargement | **Fait** | « moyenne masquée · L2 / max 256 tokens · sans préfixe · carte : 256 word pieces, moyenne, L2 », affiché comme une valeur réelle | Sans encodeur, en gris italique : « moyenne masquée · L2 / d'après la fiche du modèle, non chargé · max 256 tokens · … ». Encodeur chargé : la mention disparaît et la case reprend sa couleur. | 4-pooling-vide, 7-pooling-charge-simule |
| A4 | Carte CPU réduite au repos | **Fait** | Ordinateur 381 px, téléphone 1 172 px | Ordinateur 150 px, téléphone 811 px. La carte reprend sa taille dès qu'un vecteur est calculé. | bureau-1-vide |
| A5 | « ▶ Encoder » en fin de colonne au téléphone | **Fait** | Barre collée en bas (sticky) qui recouvre la carte CPU (chevauchement « eCpu × bar ») | Barre dans le flux, en fin de colonne, sans chevauchement. Sur ordinateur : inchangée (déjà en bas, visible). | tel390-1-vide |
| A6 | Ligne d'état de la chaîne | **Fait** | (absente) | Sans encodeur : « Encodeur non chargé · RAG indisponible ». Encodeur chargé (simulé) : « Encodeur chargé : MiniLM-L6 v2 · RAG indisponible : index vide (vue Index) ». Le texte vient de ragBlocker(), la même fonction qui autorise ou non le RAG. | 3-flux, 6-flux-charge-simule |
| B | Flux Source → Outil → Destination | **Fait** | (absent) | « SOURCE : ● Texte saisi / Fichiers texte · JSON (vue Index) / PDF / DOCX : non implémenté → OUTIL : ● MiniLM-L6 v2 · absent / E5-small multilingue · absent → DESTINATION : ● Similarité (cette page) / IndexedDB (vue Index) / Base vectorielle externe : non implémenté ». Options non faites grisées, barrées et inactives. | 3-flux, tel390-3-flux, en-GB |

## Écart volontaire avec la demande (point B)
- Les **fichiers locaux** ne sont pas grisés : la vue Index sait déjà lire les fichiers .txt, .md, .csv, .json et .html (code `extractFile`). Les griser serait faux. Le bouton ouvre la vue Index. Seuls **PDF / DOCX** sont grisés « non implémenté », car ces formats sont refusés par le code.
- Choisir MiniLM ou E5 dans OUTIL change vraiment l'encodeur actif (vérifié : `encActive` passe à « e5small » et Stockage affiche « ▸ E5-small multilingue »). C'est bloqué pendant qu'un encodeur est chargé.
- IndexedDB (vue Index) et Fichiers texte · JSON ouvrent la vue Index (vérifié).

## Cohérence avec la chaîne réelle (vérifiée)
- Sans encodeur : RAG désactivé à l'ouverture ; motif « aucun encodeur chargé (vue Embedding) » ; la ligne d'état dit « RAG indisponible ».
- Encodeur chargé (simulé) avec un index vide : motif « index vide (vue Index) », affiché tel quel.

## Non vérifié
- **Encodeur réellement chargé** : l'accès à Hugging Face est bloqué ici, je n'ai donc pas pu charger MiniLM. L'état « chargé » est **simulé**. Les textes affichés viennent du même code, mais ni le calcul des vecteurs ni le vrai déroulé de l'overlay pendant un chargement n'ont été observés.
- Android (Chrome) et iOS (Safari) réels : seulement l'émulation de Chrome (390 px).
- GPU matériel.
