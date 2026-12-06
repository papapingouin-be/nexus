# NEXUS — Traçabilité des versions

Empreintes SHA-256 et tailles des fichiers livrés dans `nexus/`. Recalculées sur les fichiers publiés par la recette 1.0 (G-07) pour 0.30 à 0.90. Un fichier ne peut pas contenir sa propre empreinte : celle de la 1.0 est donnée ici et dans son rapport.

| Version | Octets | SHA-256 | Apport | Recette propre |
|---|---|---|---|---|
| 0.30 | 107 912 | `7a06d1dbd3ac33eb8e3b340191caf8fff23f549f26255f2abf8cefac4db46b40` | socle technique file://, worker, chargement local | rapport 0.30 |
| 0.31 | 108 918 | `f54f1c12cb01b9432945f50cc768ce1468b3254bb0a7a3b034d2c2beda7f513f` | téléchargement contrôlé par tailles exactes | rapport 0.31 |
| 0.32 | 126 117 | `ca50fbc9d615b4e65f32370440aaff6c0a687e5f379738761b6cc6e7c879d4a4` | animations par événements réels, poids visibles | 34/34 |
| 0.33 | 154 047 | `d73e965dce82d53e6caa68bebc7506d417c1b529e311f310dc43429a5cbf2643` | mesures avec provenance, mémoire, inspecteurs | 45/45 |
| 0.50 | 201 563 | `b8d68e95979373c77bd20aaa0e8015aa380996df8cd0bb6e762c9cb03128cfae` | encodeur documentaire (MiniLM, E5) | 19/19 |
| 0.60 | 244 498 | `3eb60978e382bf5f7fe25ae512a3393249e81d7e1728b8ee0b73e776826be2ef` | index local IndexedDB, export, import | 21/21 |
| 0.70 | 264 128 | `8ca3ba4f71757f98cd1cb65568f0ce4b8c7764e9837845e4c632923e3aefee55` | RAG : top-k, budget exact, sources | 21/21 |
| 0.71 | 275 447 | `a1d7fd0b069182b184283da4b0fab215362fb875dd4538f4cdff467f1357baf9` | jalon 0.34 : graine, paramètres visibles, reprise exacte | 16/16 |
| 0.80 | 311 718 | `cd1c4dcafc6472037f19ad937c2692939edc50114322d58e891767872b893310` | outils locaux, schémas, autorisations | 18/18 |
| 0.90 | 359 960 | `d6b5a5dbed6635543c7fbcd6cbf33ed6503bbe84f51d858a2d0e72baa42a1a47` | circuits orchestrés, trace, relecture | 18/18 |
| **1.0** | **376 703** | `4609448a9d72e1d480b6818880dd7f324bdc0b3cc3b7378249115ec75db31ad8` | guide, données et mémoire, traçabilité, limites, exemples | voir rapport 1.0 |

Numérotation : le jalon 0.34 de la feuille de route a été livré sous le n° 0.71 parce qu'il est bâti sur la 0.70 (il contient le RAG). Les jalons 0.4x (calcul matériel) n'ont pas été réalisés.

Moteur commun à toutes les versions depuis la 0.30 : Transformers.js 3.8.1, ONNX Runtime Web (WASM), fichiers `transformers.min.js`, `ort-wasm-simd-threaded.jsep.mjs`, `ort-wasm-simd-threaded.jsep.wasm`.

Pour vérifier un fichier : `sha256sum nexus-v1.0.html` (Linux), `shasum -a 256 nexus-v1.0.html` (macOS), `Get-FileHash nexus-v1.0.html` (Windows PowerShell).
