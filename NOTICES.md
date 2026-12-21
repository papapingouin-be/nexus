# Notices de licence des composants tiers

NEXUS est sous licence MIT (fichier LICENSE). Les composants ci-dessous ne sont pas copiés dans le dépôt : ils sont chargés à l'exécution depuis leur source publique, comme le font les modèles et les bibliothèques de NEXUS.

| Composant | Version | Licence | Chargement |
|---|---|---|---|
| kokoro-js | 1.2.1 | Apache-2.0 | jsDelivr, au premier usage de Kokoro |
| @huggingface/transformers (Transformers.js) | 3.8.1 | Apache-2.0 | paquet « runtime » du gestionnaire commun |
| Kokoro-82M v1.0 ONNX (poids, onnx-community) | v1.0 | voir la fiche du modèle sur Hugging Face | Hugging Face, via les packs du gestionnaire |
| Voix Kokoro (dont ff_siwis) | — | voir la fiche du modèle | Hugging Face, via les packs du gestionnaire |
| @echogarden/espeak-ng-emscripten | 0.3.5 | GPL-3.0 (eSpeak-NG) | jsDelivr, téléchargé dans le stockage local avec la voix française ff_siwis |
| MMS-TTS français (Xenova/mms-tts-fra) | — | voir la fiche du modèle | Hugging Face, via le pack mmsfra |
| Atelier robot 1.0 (dist/robot-lab-atelier-v1.0.html) | 1.0 | voir le bloc de licence embarqué (Apache-2.0) | fichier autonome, bibliothèques embarquées |

Le dépôt ne contient aucun fichier de ces composants : les fichiers téléchargés restent dans le stockage local de l'utilisateur.
