# NEXUS 2.5 (valeurs réelles du navigateur)

- nexus-v2.5.html : SHA-256 bb80d19a7ecdb314…, 842419 octets.
- i18n-2.5/fr.json et en-GB.json.
- Ajouts : cœurs logiques (navigator.hardwareConcurrency), mémoire déclarée (navigator.deviceMemory, arrondie), stockage du navigateur (navigator.storage.estimate, approximatif), adaptateur GPU (adapter.info), maxBufferSize (limite, pas capacité). Bouton « Matériel » (détail avec sources).
- Non accessible depuis le navigateur : caches CPU, RAM totale, VRAM. Aucune taille de cache n'est affichée.
- Vérifié : bureau sans WebGPU, bureau avec WebGPU logiciel, téléphone 390 px (pas de débordement). Aucune erreur de page.
- Non vérifié : interface en anglais, GPU matériel, modèle réel (SmolLM2).
- Limite : le numéro de version dans le HTML reste 2.3.
