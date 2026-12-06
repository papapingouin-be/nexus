# NEXUS 1.4 : GPU exécuté dans la page

- Fichier : `nexus-v1.4.html`, 793 361 octets, SHA-256 `8e9646e8…`
- Base : `nexus-v1.3.html` (SHA `497b39e6…`), non modifiée. 1.1 et 1.3 ne sont pas touchées.
- Build : `recette-1.4/build/build140.py nexus-v1.3.html nexus-v1.4.html`

## Ce qui change

- Quand le choix est GPU, l'inférence tourne dans le thread principal de la page, et non plus dans le worker. Le worker reste utilisé pour le CPU, avec le même code d'inférence.
- Si WebGPU n'est pas disponible dans la page, la version 1.4 le signale et passe sur le CPU (worker). La raison indique les trois tentatives `requestAdapter`.
- La carte CPU/GPU et la puce d'en-tête restent celles de la 1.3.

## Résultats (poste de bureau Chrome, test automatique)

| Test | Résultat |
|---|---|
| Chargement avec `--enable-unsafe-webgpu` | PRÊT, backend ONNX Runtime WebGPU, adaptateur logiciel SwiftShader (signalé comme tel) |
| Arrêt pendant la génération | Fin « arrêt » |
| Reprise | 40 jetons, fin « limite », cache K/V sur le GPU (64 000 o, estimé) |
| Mesures | Backend et adaptateur marqués observés, cache K/V marqué estimé |
| Déchargement | Fetch et globaux restaurés |
| Erreurs console / requêtes réseau | Aucune |
| Repli sans indicateur WebGPU | Demande GPU, calcul CPU, raison des trois tentatives affichée |
| CPU (worker) | Même sortie que la 1.3 (test pack à poids aléatoires, donc texte sans sens attendu) |

Journaux dans `recette-1.4/logs/`.

## Risques à vérifier

1. **Arrêt et reprise sur un vrai GPU** : testés seulement sur l'adaptateur logiciel SwiftShader.
2. **Blocage du thread principal** : pendant les opérations GPU, la page peut ralentir (défilement, boutons). Non mesuré.
3. **Enveloppe WebAssembly.Memory** : restaurée seulement au déchargement. Un changement de modèle sans déchargement garde l'enveloppe active.
4. **window.fetch** : remplacé pendant le chargement, restauré à l'état « prêt ».

## Non testé

- **Android (Chrome)** : non testé ici. C'est là que le GPU ne s'activait pas en 1.1 et 1.3. La 1.4 doit maintenant être vérifiée sur le téléphone de Lo.
- **Safari iOS** : non testé.
- **SmolLM2 réel** et **GPU matériel** : non testés (Hugging Face bloqué ici). Les tests utilisent un pack à poids aléatoires.
