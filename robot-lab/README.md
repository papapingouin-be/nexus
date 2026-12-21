# Atelier robot 1.0

Application autonome (un seul fichier HTML, sans ressource externe). Elle n'est pas un onglet de NEXUS.

- `src/` : sources. `index.html` contient les marqueurs `@@STYLE@@`, `@@ENGINE@@`, `@@VIEWER@@`, `@@APP@@`, remplacés par les fichiers voisins.
- `build/build.py` : assemble `src/` dans `dist/robot-lab-atelier-v1.0.html` (à la racine du dépôt).
- Le code de `viewer.js` et `app.js` est une sortie de bundle : les licences des bibliothèques embarquées figurent dans le fichier (bloc Apache-2.0 en fin de `app.js`).

Vérification : reconstruire depuis `src/` redonne le fichier livré, octet pour octet.
