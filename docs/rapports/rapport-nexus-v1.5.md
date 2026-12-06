# NEXUS 1.5 : guide d'activation GPU et schéma CPU / GPU

- Fichier : `nexus-v1.5.html`, 797 230 octets, SHA-256 `c8509d34…`
- Base : `nexus-v1.4.html` (avec la mention de blocage WebGPU). 1.1, 1.3 et 1.4 ne sont pas modifiées.
- Build : `recette-1.5/build/build150.py nexus-v1.4.html nexus-v1.5.html`

## Ce qui change

- **Bouton « Activer le GPU ? »** à côté du choix CPU/GPU. Il ouvre un guide pas à pas : chrome://flags, « Unsafe WebGPU », Enabled, relancer Chrome. Une page web ne peut pas activer ce réglage elle-même. Le guide précise qu'il est expérimental, que le GPU utilisé est celui de Chrome sur l'appareil, et que le calcul logiciel (SwiftShader) n'est pas plus rapide que le CPU.
- **Schéma pédagogique CPU / GPU** au-dessus du pipeline. Le CPU traite une tâche après l’autre. Le GPU reçoit un lot dans une file, le traite en blocs parallèles (bloc 1, bloc 2, … bloc n), puis renvoie le résultat. La voie active est en surbrillance. Le nombre de blocs n est marqué ILL (illustratif) : il dépend de l’appareil et n’est pas mesuré. Aucune durée n'est mesurée dans le schéma.
- Le pipeline du modèle reste identique pour le CPU et le GPU ; seul le lieu de calcul change.
- Mention de blocage (héritée de la 1.4) : si Chrome ne fournit aucun adaptateur, le message de repli donne la raison et renvoie à chrome://gpu.

## Tests (poste de bureau Chrome)

| Test | Résultat |
|---|---|
| Guide ouvert par le bouton | Affiché, sans erreur |
| Schéma et surbrillance | Voie GPU active avec le réglage ; voie CPU sans |
| GPU avec `--enable-unsafe-webgpu` : chargement, arrêt, reprise, mesures, déchargement | Passe, zéro erreur, zéro requête réseau |
| CPU (worker) | Même sortie que la 1.4, zéro erreur |

Limites : SwiftShader sur bureau n'est pas un gain de vitesse. Le GPU Android n'est mesuré que par Lo.

## Non testé

- Android (Chrome) : non testé ici. Sur le téléphone de Lo, le GPU est bloqué par Chrome sans le réglage, et fonctionne avec le réglage (retour de Lo).
- Safari iOS : non testé.
- SmolLM2 réel et GPU matériel : non testés (Hugging Face bloqué ici).
- Chevauchement connu du bloc MLP à 1366 px, déjà présent en 1.4 : non corrigé.
