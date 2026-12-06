# NEXUS 1.0 — Limites connues

Les mêmes limites sont affichées dans l'application (ⓘ → Limites connues).

| Domaine | Limite |
|---|---|
| Modèles validés | SmolLM2-135M-Instruct q4 est le modèle de référence. 360M et les modèles multilingues ne sont pas validés dans NEXUS. |
| Calcul | CPU uniquement, ONNX Runtime WASM, 1 thread. En `file://`, la page n'est pas isolée (cross-origin), donc pas de threads WASM. WebGPU n'est ni testé ni utilisé : le jalon V0.4x (calcul matériel) n'a pas été réalisé. |
| Mémoire | Mémoire WASM observée ; cache K/V estimé (tenseurs JS du worker, hors mémoire WASM) ; activations et buffers internes non exposés (N.D.). |
| Qualité | Un modèle de 135 M de paramètres se trompe souvent, surtout en français. NEXUS montre le mécanisme, pas une réponse fiable. |
| RAG | Le RAG ne supprime pas les hallucinations. Le budget de passages est exact pour le tokenizer du LLM ; la pertinence dépend de l'encodeur. |
| Documents | Extraction : texte, Markdown, CSV, TSV, JSON, HTML, XML, journaux. PDF et DOCX ne sont pas lus dans le navigateur : les convertir en texte. |
| Outils | SmolLM2-135M n'est pas entraîné de façon fiable à l'appel d'outils ; il propose rarement un appel valide. NEXUS le montre sans le corriger. Aucun code produit par le modèle n'est exécuté. |
| Circuits | 8 types de composants fixes. Pas d'exécution parallèle : un seul LLM et un seul encodeur à la fois. |
| Stockage | Stockage du navigateur en `file://` vérifié sous Chromium (Chrome), non testé ailleurs. Effacer les données du navigateur efface l'index et les circuits : les exporter pour les conserver. |
| Reproductibilité | Une même graine donne le même texte sur la même machine et la même version. Entre machines, de petits écarts de calcul flottant restent possibles (non mesuré). |
| Recette | Recette automatique avec des packs de test à poids aléatoires et MiniLM réel. SmolLM2, E5 et MiniLM INT8 de Xenova réels n'ont pas pu être exécutés dans l'environnement de recette (Hugging Face inaccessible) : à valider sur votre machine. |

## Jalons de la feuille de route non réalisés

- **V0.4x calcul matériel** (WebGPU, threads WASM) : non commencé. NEXUS affiche les capacités détectées (ⓘ → Traçabilité) mais n'utilise que le CPU.
- **Manifeste et intégrité des modèles** (prévu en 0.31) : le contrôle porte sur les tailles exactes du moteur ; il n'y a pas de manifeste signé ni de contrôle SHA-256 des poids du LLM. L'empreinte SHA-256 du poids de l'encodeur est calculée et liée à l'index, sans valeur de référence à laquelle la comparer.
- **Comparaison reproductible entre modèles** : la comparaison porte sur deux runs du même modèle.
