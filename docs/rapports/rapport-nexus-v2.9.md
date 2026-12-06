# NEXUS 2.9 (flèches du parcours)

- nexus-v2.9.html : SHA-256 e73ca88b3f1389c5…, 849337 octets.
- i18n-2.9/fr.json et en-GB.json.
- Flèches : txt in → RAM, VRAM → RAM (logits, mode GPU), RAM → txt out. Mesurées : aucune ne traverse une boîte de contenu.
- VRAM : visible seulement avec un adaptateur réel ; texte « active » en GPU.
- Assistant : « Fermer » sur chaque étape ; « Passer » sur l'étape Modèle.
- Vérifié : bureau CPU, bureau GPU forcé, téléphone CPU ; aucun chevauchement de boîtes ; anglais sans texte français visible.
- Non vérifié : sortie réelle de texte (pas de modèle ici) ; blocage au chargement du modèle sur appareil ; téléphone en GPU.
