## 7.0.2 — Atelier Embedding texte

- Nouveau parcours pédagogique texte → passages → encodeur local → vecteurs réels → projection ACP 2D et cosinus complet, sans indexation.

# Changelog

Les livrables se trouvent dans `dist/` et les anciennes versions dans `versions/html/`.

## Robot ESP8266 · firmware v2

- Page servie par l'ESP entièrement refaite : robot vu de dessus, chaîne capteurs, cerveau, moteurs, schéma du réseau et carte des décisions en direct, manette, éditeur de blocs, oscilloscope.
- IA sur la carte : réseaux de RobotLab, apprentissage par l'exemple (petit réseau entraîné sur l'ESP, plus proches voisins qui demandent de l'aide), détecteur d'anomalie et reconnaissance de signaux.
- Import direct des fichiers `robot-policy-v2.json`, `robot-program-v3.json` et `robot-blockly.json`.
- Aperçu sans robot : `docs/robot-esp-apercu.html`. Détails : `car-esp8266/firmware/nexus_robot/README.md`.

## 7.0.1 · Page en ligne à jour

- La page GitHub Pages (`docs/index.html`) reprend désormais le livrable `dist/` de cette version. Elle n'était pas reconstruite depuis 7.0 : le bloc « VOIX KOKORO 82M » et ses styles (`#kvBox`, `[FR]` à côté de Kokoro) manquaient à la page publiée.
- Numéro de version passé à 7.0.1 (`VERSION`, README, livrable `dist/nexus-v7.0.1-scenarios.html`). Le livrable 7.0 reste dans `dist/`.

## 7.0 · Atelier robot séparé ; voix française

- **Entraînement retiré de NEXUS** : la vue, son code (`js/49-entrainement.js`), son bouton, la réception de CSV collé et son test 6.3 sont supprimés. Le dossier `Vérifier` garde Exercices et Scénarios.
- **Retiré de NEXUS** : la boîte « Voiture 3D · rejeu du CSV » (Entraînement), son script, son modèle GLB, son projet d'exemple, son test et les puces du README.
- **Atelier robot 1.0** : application autonome, hors de NEXUS. Sources dans `robot-lab/src/`, fichier livré `dist/robot-lab-atelier-v1.0.html`. Un lien « Atelier robot » ouvre ce fichier depuis l'en-tête de NEXUS. Reconstruire depuis les sources redonne le fichier livré à l'identique.
- Voix française ff_siwis : voir 6.13 (eSpeak-NG téléchargé avec la voix et réutilisé hors connexion).
- Notices de licence : NOTICES.md.

## 6.13 · Kokoro dans le gestionnaire commun

- Kokoro 82M est un pack du catalogue, comme les autres modèles : états, Télécharger, charger, décharger, erreur et nouvel essai. Pas de carte ni de bouton propres.
- Cinq voix anglaises (af_heart, af_bella, bf_emma, am_michael, bm_george), choisies dans Modèles et moteurs › Texte → parole. La synthèse utilise la voix choisie.
- Le panneau « Voix de l’avatar », ses sept lignes, la démonstration propre et le bouton ⚙ de la vue Avatar sont retirés. L'Avatar utilise le moteur choisi dans Modèles et moteurs.
- Les catégories à deux modèles (Texte → parole) affichent les deux lignes, sans « 1 autre modèle au catalogue ».
- Changer de moteur libère l'ancien (Kokoro → MMS-TTS et retour) : référence et sessions ONNX. Déchargement pendant une synthèse ou un chargement : sans effet à retardement.
- Arrêt de la voix pendant la synthèse : pas de lecture ensuite.
- Français : MMS-TTS inchangé.
- Téléchargement › Voix Kokoro 82M : chaque voix officielle est une ligne (par langue), avec « Télécharger › » du gestionnaire commun. Import d'une voix personnelle (.bin de 522 240 octets, nom et langue). Les voix installées apparaissent dans le sélecteur Texte → parole. Seules les voix anglaises sont utilisables.
- Voix française ff_siwis (Téléchargement › Voix Kokoro 82M, groupe Français). Phonèmes : eSpeak-NG (@echogarden/espeak-ng-emscripten 0.3.5, fichiers espeak-ng.js et espeak-ng.data) téléchargés avec la voix par le gestionnaire commun, dans le stockage local, et réutilisés hors connexion ; puis tokenizer et modèle Kokoro existants (generate_from_ids). Rien d'eSpeak-NG n'est hébergé dans le dépôt. Anglais et MMS-TTS inchangés. Notices : NOTICES.md.
  - Testé : téléchargement de la voix et d'eSpeak-NG par le gestionnaire (3 fichiers stockés) ; phonèmes réels d'eSpeak-NG dans Chromium relus depuis le stockage hors connexion ; synthèse française avec ff_siwis (tokenizer et generate_from_ids, module Kokoro simulé) ; lecture dans l'Avatar ; anglais inchangé.
  - Non testé : la voix française réelle (poids Kokoro et fichier ff_siwis.bin, Hugging Face inaccessible depuis le conteneur). Non vérifié : que le tokenizer de Kokoro accepte tous les symboles IPA produits.
- Vue Avatar : liste lecture seule des voix installées, et chargement d'une tête GLB personnelle (la bouche ne bouge que si le GLB a les déformations jawOpen et vowel_AA).
- Texte long : lu par morceaux de phrases (≈200 caractères), avec une pause entre deux morceaux : la page ne se fige plus. L'arrêt interrompt la synthèse.
- Avatar : la question part avec la consigne « Réponds en français. », comme le cours. Le texte affiché reste celui de l’utilisateur. Test avec un vrai modèle non fait (huggingface.co bloqué ici).
- Testé avec des fichiers de test et un module Kokoro simulé (Chromium). Poids réels non testés : huggingface.co et cdn.jsdelivr.net sont inaccessibles depuis le conteneur.

## 6.12 · Avatar : moteur vocal et voix au choix

- Moteur et voix : ceux du gestionnaire commun, choisis dans Modèles et moteurs › Texte → parole. L'Avatar lit le pack choisi, sans second réglage.
- **MMS-TTS français** utilise le modèle déjà présent dans Modèles et moteurs › Texte → parole (pack mmsfra), sans réseau une fois téléchargé. Refusé avec un message s'il n'est pas téléchargé.
- **Kokoro 82M** : pack `kokoro82` du catalogue (cinq voix anglaises : af_heart, af_bella, bf_emma, am_michael, bm_george, choisies dans Modèles et moteurs › Texte → parole), téléchargé et géré comme les autres modèles : états, Télécharger, charger, décharger, erreur et nouvel essai. Les fichiers du pack sont copiés dans le cache du navigateur sous les URL que lit kokoro-js ; le module kokoro-js vient toujours de jsDelivr au premier chargement. Fichiers listés d'après kokoro-js 1.2.1, non vérifiés sur le dépôt.
- **Voix française ff_siwis : non branchée.** Kokoro la phonémise avec espeak-ng (fr-fr). Le paquet `phonemizer` embarqué dans kokoro-js ne contient que l'anglais, et les paquets espeak-ng avec le français sont sous GPL-3 : décision à prendre avant de les ajouter.
- Configuration des voix déplacée dans Modèles et moteurs › Texte → parole (panneau « Voix de l’avatar ») : moteur, voix, langue, état de la tête, de la voix et des lèvres. La vue Avatar ne garde que la tête et les boutons de test. Le bouton ⚙ de la vue Avatar ouvre ce panneau.
- Le panneau est en français quelle que soit la langue de l’interface.
- Bouton « Configuration de démonstration » : tête de test et phrase de test avec la voix choisie.
- Carte de configuration : moteur, appareil, état réel ; taille N.D. (non mesurée).
- Synchronisation labiale toujours approximative : amplitude du son, pas les phonèmes.
- Testé avec des fichiers de test et un module Kokoro simulé (Chromium) : états, cache, cinq voix, synthèse, arrêt pendant la synthèse, changement Kokoro → MMS-TTS avec libération de Kokoro, chargement interrompu, erreur et nouvel essai.
- Non vérifié ici : l'inférence réelle de Kokoro et de MMS-TTS (Hugging Face et jsDelivr ne sont pas accessibles depuis le conteneur de développement).

## 6.7 · Projet voiture et aide au choix du modèle

- **Charger le projet** (vue Entraînement) : un dossier avec `projet.json`, le CSV et, en option, le GLB. Les données, la voiture et les réglages (vitesse max, braquage, empattement, rayon de roue) sont injectés au bon endroit. Exemple : `samples/projet-voiture/`.
- Popup « Bien choisir » dans Modèles et moteurs : modèle, moteur, CPU ou GPU, avec des conseils (PR #94).
- Toujours hypothèse, non mesurée : la vitesse et le braquage de la trajectoire de la voiture.

## 6.6 · Voiture 3D : rejeu du CSV

- La vue Entraînement affiche le robot suiveur (GLB, assets/car/) et rejoue le CSV chargé : `commande_traction` et `commande_direction`, ligne par ligne.
- La trajectoire est schématique : **position non mesurée**. Vitesse maximale (0,3 m/s) et braquage (±18°) sont des hypothèses écrites dans le code.
- Une commande dont la valeur absolue dépasse 1 est ramenée à [-1 ; 1] par son maximum.
- Pas de capteur simulé, pas de collision, pas de contrôle moteur.

## 6.11 · Carte Avatar complète

- Les huit lignes de la configuration de l'Avatar affichent l'état réel : modèle, tête, voix, profil (exclu, consentement), langue, sortie audio, synchronisation labiale, animation.
- Plus de « Limite » ou « Pas encore branché » : chaque ligne dit ce qui est prêt, en cours ou en attente.

## 6.10 · Carte Avatar lit l'état réel

- La carte de configuration de l'Avatar affiche l'état réel : modèle chargé ou non, tête chargée ou non, voix prête ou non.
- Limite connue : Kokoro n'est pas encore une entrée de Modèles et moteurs ; il reste utilisé par l'onglet Avatar.

## 6.9 · Voix Kokoro et bouche dans l'onglet Avatar

- « Dire la phrase de test » lit une phrase avec Kokoro 82M (kokoro-js, Apache-2.0), chargé depuis jsDelivr au premier usage. Connexion requise.
- La mâchoire de la tête suit l'amplitude du son pendant la lecture, puis revient au repos. C'est approximatif : pas de phonèmes.
- « Lire les réponses » lit les réponses du chat au fur et à mesure.
- Si la voix échoue, le message d'erreur s'affiche et le texte reste dans le chat.
- Limite : les voix Kokoro de cette version sont anglaises. Pas de voix française dans kokoro-js 1.2.1.
- Supertonic et ElevenLabs ne sont pas inclus.

## 6.8 · Carte Avatar guidée, version dans le titre

- Le titre de la page affiche la version (NEXUS 6.8).
- La carte de configuration de l'Avatar donne, ligne par ligne, le parcours de test : ce qui est requis, la tête de test, le moteur vocal recommandé (Kokoro), et ce qui n'est pas encore branché.

## 6.5 · Tête de test dans l'onglet Avatar

- L'onglet Avatar charge une tête de test GNM (Apache-2.0, modifiée : morph targets nommés), à la demande.
- Test des déformations : quatre formes réglées à la main. Pas de voix ni de synchronisation labiale pour l'instant.
- En cas d'échec de chargement : « Avatar 3D non chargé » avec la raison ; le chat reste utilisable.
- Provenance et avertissement de checksum : `assets/avatar/NOTICE.md`.

## 6.4 · Avatar (étape 1) et écrans du projet

- **Avatar** est une nouvelle vue (entrée « Avatar » dans Agir) : un chat avec le modèle déjà chargé dans Modèles et moteurs, avec arrêt de la génération et popup de configuration.
- Les réglages sans objet (voix, lèvres, animation) restent grisés, avec leur raison. Rien n'est mémorisé à cette étape.
- Le design des écrans du projet voiture est dans `docs/maquettes/6.4/design-ecrans-projet.md` (sans code).

## 6.1 · Parcours enseignant

- **Mes cours** regroupe les imports PDF, images et textes, la correction, le découpage et la recherche dans un document ou une collection. Le cours de physique intégré fonctionne sans modèle en mode TF-IDF.
- **Vecteurs 3D** montre la projection de la question et des passages, la variance conservée et les contributions au cosinus.
- **Historique** permet de choisir les messages transmis, de vérifier le contexte et de reprendre une copie locale. La limite de zéro message est respectée.
- **Génération** propose des activités pédagogiques et une comparaison avec les extraits effectivement transmis. Les citations manquantes ou inconnues sont signalées.
- Les vues reprennent le style de Modèles et moteurs. L’import de plusieurs packs distingue leurs sous-dossiers. Les lecteurs PDF et OCR acceptent les fins de ligne Windows après vérification de leur empreinte.
- **Moodle DEV** présente un projet de connecteur de type MCP, sans client ni accès externe.

[Guide de classe](docs/guide/PARCOURS-ENSEIGNANT.md) · [Fichier HTML](dist/nexus-v6.1-scenarios.html) · [Recettes Chrome](tests/recettes/6.1)

## 6.0 : refonte visuelle et parcours de l'utilisateur
Demande de Lo (thread « Plan RAM and VRAM teaching tab ») : reprendre son visuel « Modèles et moteurs » sans le dégrader, refaire le visuel de NEXUS pour que tout ait du sens, supprimer les flux en double, version prête pour la production. Réflexion : `parcours-utilisateur-6.0.md` (fichiers du projet).
- Nouvelle vue **Modèles et moteurs** (visuel de référence de Lo, porté sous `#viewModels`, classes `mm-`) : 01 entrée et sortie (6 transformations), 02 modèle, 03 moteur (ONNX Runtime, wllama, WebLLM ; MediaPipe grisé, non intégré), 04 cible CPU (WASM) ou GPU (WebGPU), barre d'action fixe (charger, décharger, télécharger). Le parcours ENTRÉE → MODÈLE → MOTEUR → SORTIE et les cartes CPU+RAM, GPU+VRAM lisent l'état réel : poids = taille des fichiers .onnx (OBS), capacité WASM relevée par le worker (OBS), travail = capacité − poids (EST), threads de la session (OBS), débit decode du dernier run (OBS) ; charge CPU/GPU, RAM totale et VRAM : N.D. Barre hachurée quand la capacité est inconnue (pas d'aplat « plein »).
- En-tête en deux rangées : étapes 01 Inférence, 02 Connaissances, 03 Agir, 04 Vérifier, puis les vues de l'étape. Arrivée sur Modèles et moteurs. Palette, panneaux et typographie du visuel de référence appliqués à toutes les vues (leur disposition est inchangée).
- Flux en double retirés, tous renvoyés vers Modèles et moteurs : popup « Configuration du LLM », PARAMÈTRES › Modalités et Calcul (remplacés par un résumé « configuration active »), Téléchargement › Charger (devient « Configurer et charger › »), Embedding › choix de l'encodeur, CPU/GPU et Charger, fenêtre Stockage › Sélectionner et Charger. Aucun second chemin de chargement : les commandes appellent les fonctions existantes.
- La carte Stockage passe de l'Exécution à Téléchargement. La vue CPU/GPU de l'Exécution est conservée.
Vérifié : build ; Chromium headless à 1920, 1440, 1366, 1024 et 390 px : aucune erreur de page, toutes les vues s'ouvrent, choix de moteur, de cible et de threads synchronisés avec les réglages existants (engSel, devSel, thrSel, encDevPref), redirections des anciens points d'entrée, fiches ⓘ ; rendu « chargé » contrôlé avec un état simulé (fichiers factices) ; tests profiles et tool-modes OK.
Non vérifié : chargement réel d'un modèle (huggingface.co inaccessible ici), téléphone réel, traduction en-GB des nouveaux libellés (interface en français).

## 5.0 : version consolidée (fusion de la série 4.1 à 4.110)
Tout le travail des branches de la série 4.x est fusionné dans main. Les branches de travail de cette série sont supprimées après fusion.
- Configuration du LLM : une seule popup (modèle, moteur, CPU ou GPU, threads, situation 1 à 6) ; la zone PARAMÈTRES › Calcul n'a plus de « ? ».
- Ligne des boutons : pastille de situation et bouton « Choix du dossier » (icône rouge clignotante, puis verte).
- Moteurs LLM iframe (Wllama GGUF, WebLLM MLC) : téléchargement GGUF reprenable, WebLLM vérifié par une génération avant « prêt ».
- Fichiers de langue fr et en-GB mis à jour pour les nouveaux libellés.
- Démo en ligne : lien en tête du README (GitHub Pages, dossier docs/).
Non vérifié : téléphone, téléchargements réels, moteurs réels, GitHub Pages (à activer dans les réglages du dépôt).

## 4.110 : configuration du LLM plus lisible, téléchargement GGUF reprenable
Demandes de Lo (thread « Polish LLM config popup and fix load error ») sur le journal du téléphone (Chrome Android, 12 déc.).
- PARAMÈTRES › Calcul : le « ? » de la zone Situation est retiré. La pastille Situation est plus petite et place sur la ligne des boutons, avant ⏏.
- Nouveau bouton « ▱ Choix du dossier » avant ⏏ : rouge clignotant tant qu'aucun dossier de modèles n'est choisi, vert ensuite. Sans sélecteur de dossier (navigateur mobile), il ouvre l'import de dossier existant.
- Cause de l'erreur Wllama : le cache OPFS est refusé (page ouverte comme fichier), donc téléchargement d'un seul flux ; il s'arrête à 75 % avec « TypeError: network error » (une coupure réseau suffit). Correction : téléchargement par morceaux reprenables (en-tête Range), jusqu'à 6 reprises sans progrès, journal des coupures.
- WebLLM « prêt en 2 s avec 0 Mo » : le moteur ne se déclarait pas prêt sans preuve. Il génère maintenant un token de test avant « prêt », et journalise le message de chargement de WebLLM.
- L'ancien chemin ONNX n'est pas modifié.
Vérifié : build ; test headless (Chromium, 390 px) de la ligne des boutons (pastille, bouton rouge puis vert, plus de « ? ») ; test de la fonction de téléchargement contre un serveur simulé (coupures, reprise, serveur sans Range, abandon après 6 reprises). Le chemin WebLLM (génération de test) n'est pas exécuté : le moteur réel n'est pas chargé ici.
Non vérifié : téléphone, téléchargement réel depuis Hugging Face, reprise réelle après coupure, sélecteur de dossier sur Android (Chrome mobile ne propose peut-être pas showDirectoryPicker).

## 4.109 : configuration du LLM dans une seule popup
Demande de Lo : la zone « choix modèle, situation 1 à 6, CPU ou GPU, moteur » est confuse et bogue avec Qwen3 en ONNX local. Une seule popup, plus cohérente.
- PARAMÈTRES › Calcul : une ligne résumée (« ⚙ GPU · Qwen3 0.6B · ONNX ») ouvre « Configuration du LLM ». Les anciens contrôles restent masqués et pilotés par la popup.
- La popup a quatre parties : 1 modèle ONNX (ou aucun), 2 moteur (ONNX local, Wllama, WebLLM), 3 calcul (CPU ou GPU, threads), 4 situation de la recette 1 à 6. Les réglages se changent avant le chargement.
- Avec un moteur iframe, le modèle est imposé par le moteur ; un lien mène aux réglages iframe (URL GGUF, MLC, journal).
- Le bug signalé (Qwen3 et ONNX local) n'a pas été reproduit en headless : pas d'erreur de page dans le parcours choix de modèle, moteur, GPU, situation. La cause reste à confirmer avec le journal de Lo.
Vérifié : build OK ; test headless de la popup (modèle, moteur, aucun, GPU, situation 3, résumé) ; ancien chemin et Wllama : chargement et génération simulés.
Non vérifié : téléphone, et le plantage ONNX (la mémoire, traitée en 4.108).

## 4.108 : Qwen3 ONNX en q4f16 avec poids séparés (moins de mémoire au chargement)
Journal de Lo : model_q4.onnx (877 Mo, un seul fichier, embeddings en fp32) ferme la page à la création de la session (fichier en mémoire JS + copie dans le tas WASM).
- Nouveau pack « Qwen3 0.6B · q4f16 poids séparés » : graphe onnx/model_q4f16.onnx (0,3 Mo) + onnx/model_q4f16.onnx_data (570 Mo), dépôt econetworkai/Qwen3-0.6B-ONNX-external-data ; config et tokenizer d'onnx-community/Qwen3-0.6B-ONNX. L'ancien pack Qwen3 Q4 reste.
- Worker : dtype lu sur le pack (q4 par défaut) et use_external_data_format = nombre de fichiers .onnx_data du pack (sert aussi aux LLM du catalogue HF qui en ont).
Vérifié : en headless, le worker lit model_q4f16.onnx puis model_q4f16.onnx_data et les passe à ONNX Runtime ; ONNX Runtime web 1.22 (celui de Transformers.js 3.8.1) exécute sur CPU (WASM) en float16 MatMulNBits, SimplifiedLayerNormalization, SkipSimplifiedLayerNormalization et GroupQueryAttention (petits graphes de test).
Non vérifié : les vrais fichiers (huggingface.co fermé dans le conteneur), le pic mémoire réel et le téléphone.

## 4.107 : Wllama (GGUF) corrigé quand la page est ouverte comme fichier
Journal de Lo (téléphone, page ouverte en content://) : ONNX Qwen3 ferme la page après la lecture des 877 Mo ; WebLLM MLC fonctionne ; Wllama GGUF en erreur dès l'import du moteur.
- Import du fichier ESM du paquet @wllama/wllama@2.4.0 (autonome) avant les versions réécrites par jsDelivr (+esm) et esm.sh.
- Page sans origine (file://, content://) : le worker de Wllama est lancé en mode classique (le mode module y est refusé sans message).
- Cache OPFS de Wllama refusé dans ce cas : repli sur un téléchargement direct sans cache.
- Le panneau de chargement affiche le texte de l'erreur au lieu de « erreur du worker ».
Vérifié : en headless (file://), avec la vraie bibliothèque Wllama 2.4.0 : import, worker, WASM, et lecture du fichier par llama.cpp (un faux GGUF est refusé proprement). Moteurs simulés : chargement, génération, arrêt OK.
Non vérifié : un vrai GGUF Qwen3 (Hugging Face fermé dans le conteneur), téléphone.

## 4.106 : nouvelle approche de chargement du LLM (moteurs en iframe isolée)
Demande de Lo : reprendre l'approche du banc « nouveaux moteurs V4 » (Qwen3 0.6B Q4 a répondu sur smartphone), sans supprimer l'ancien système.
- PARAMÈTRES › Calcul : nouveau choix du moteur du LLM texte : ONNX local (ancien, inchangé), Wllama GGUF, WebLLM MLC. Bouton « ⚙ Moteur » pour les réglages. Les deux nouveaux moteurs apparaissent aussi dans la ligne Texte des Modalités (état « via réseau »).
- Chaque moteur tourne dans une iframe sandbox créée au chargement et supprimée au déchargement, avec battement (0,7 s) et arrêt sans signe de vie après N s (30 s par défaut).
- Wllama : GGUF depuis une URL, ou recherche automatique d'un Q4 dans Qwen/Qwen3-0.6B-GGUF, bartowski, unsloth ; import jsDelivr puis esm.sh.
- WebLLM : identifiant du catalogue, AUTO = premier Qwen3 0.6B ; un identifiant absent est signalé.
- Réglages (localStorage nexus.altCfg) : URL GGUF, identifiant MLC, n_ctx, threads, tokens max (= gen.max), délai sans signe de vie, /no_think pour Qwen3.
- Journal des moteurs : localStorage (nexus.altLog), export JSONL, écriture directe dans un dossier si le navigateur le permet ; une fermeture brutale pendant un chargement ou un run est signalée au démarrage suivant.
- Génération, arrêt, affichage, historique, outils : chemin existant, via les mêmes messages que le worker. RAG : budget estimé (3,5 caractères par token). Pas de reprise (⏵), pas de logits ni de cache K/V observés avec ces moteurs.
Vérifié : build OK ; test headless avec moteurs simulés (chargement, génération, arrêt, déchargement, Wllama et WebLLM) ; ancien chemin : la page démarre sans erreur, choix par défaut inchangé.
Non vérifié : vrai téléchargement et vraie génération (réseau Hugging Face et CDN fermé dans le conteneur), téléphone.

## 4.105 : LLM texte « aucun », conversation en 3 modèles
Demande de Lo : SmolLM2 n'est plus imposé, et la conversation son vers son passe par Whisper, SmolLM2, MMS-TTS.
- LLM texte : « aucun » est un choix dans PARAMÈTRES. Dans ce cas, aucun LLM ne se charge (mémorisé dans ce navigateur, clé nexus.txtNone).
- Conversation (son en entrée et voix en sortie) : Whisper transcrit, puis est déchargé ; SmolLM2 répond, puis est déchargé ; MMS-TTS lit la réponse. Un seul modèle en mémoire à la fois. Si SmolLM2 n'est pas choisi, le message le dit.
- Image vers texte : description seule dans SORTIE, sans LLM (déjà le cas depuis la 4.71).
Vérifié : build OK, test headless du choix « aucun » (état et mémorisation). Le message de conversation sans LLM est vérifié.
Non vérifié : la conversation complète (les trois modèles) sur téléphone.
Reste à faire : tableau en arbre et barre globale du chargeur.

## 4.103 : Florence-2 reste chargé quand SmolLM2 se charge
Cause : depuis la 4.92, charger le LLM déchargeait Florence-2 sans message visible. D'où le refus « Florence-2 n'est pas prêt » après le chargement de SmolLM2 (journal de 22:16).
Maintenant : choix de Lo (« garder les deux »). Le chargement du LLM ne décharge plus Florence-2, Whisper ni MMS-TTS.
Vérifié : build OK, la page démarre et le test d'image ne produit pas d'erreur.
Non vérifié : sur téléphone. Ce mode a planté sur le téléphone par le passé (Florence-2 puis SmolLM2). Test à faire : Florence-2, puis SmolLM2, puis image et ▶ Générer, avec le journal après chaque étape.

## 4.102 : Florence-2 ne se remet plus « prêt » sans worker
Cause (journal de Lo, 4.101) : « worker=false · phase=ready · unl=true ». Le worker était déchargé, mais la phase était restée « prêt ». Dans le code, chaque message du worker passait par la ligne qui met la phase à « prêt », y compris les messages de progression et de journal, pendant le chargement comme après un déchargement. Cela explique aussi le vert affiché pour un modèle absent.
Maintenant : seul un résultat de calcul (type « result ») change la phase, et seulement si le worker est toujours celui du modèle.
Vérifié : build OK, la page démarre et le test d'image ne produit pas d'erreur de page.
Non vérifié : sur téléphone. Le test à faire : charger Florence-2, décharger-le (rangée ENTRÉE, ou charger le LLM), puis choisir une image et appuyer sur ▶ Générer.

## 4.101 : diagnostic du refus « Florence-2 n'est pas prêt »
Cause : sur le téléphone, Florence-2 apparaît vert en mémoire, mais ▶ Générer refuse. Le code ne montre pas encore pourquoi.
Maintenant : chaque refus écrit dans le journal l'état réel de Florence-2 (worker, phase, déchargé, mode, média). Aucun comportement n'est changé.
Vérifié : build OK, la page démarre sans erreur.
Non vérifié : sur téléphone. Le journal après un refus dira quelle valeur bloque.

## 4.100 : le message de l'image suit l'état réel de Florence-2
Cause : sur la capture de Lo, la rangée Florence-2 est verte (en mémoire), mais le message d'ENTRÉE affiche encore « Florence-2 n'est pas prêt ». Ce message était écrit une fois au moment du refus, et rien ne le remettait à jour quand Florence-2 passait en mémoire.
Maintenant : le message d'une image choisie est recalculé à chaque chargement ou déchargement de Florence-2 (mediaSyncVis). Il dit « prêt » quand Florence-2 est en mémoire, et « charge Florence-2 » sinon.
Vérifié : build OK. Test headless : message « attente » sans Florence-2, puis « prêt » après passage de Florence-2 à l'état prêt.
Non vérifié : sur téléphone.

## 4.99 : le mode Image tient sans Florence-2 chargé
Cause : trois retours automatiques au mode Texte (entreeSync, et une garde dans mediaRender) remettaient ENTRÉE en mode Texte dès que Florence-2 n'était pas chargé. Résultat sur le téléphone : la zone de texte restait visible, et la sortie venait de SmolLM2.
Maintenant : après le choix d'une image, ENTRÉE reste en mode Image, la zone de texte est masquée. Les trois retours automatiques sont retirés. ▶ Générer reste refusé tant que Florence-2 n'est pas prêt.
Vérifié : build OK. Test headless : après choix d'une image, mode = image, zone de texte masquée (display none), aucun worker Florence-2 créé.
Non vérifié : sur téléphone. La sortie texte de SmolLM2 après ▶ Générer est le flux prévu (description puis LLM).

## 4.98 : choisir une image ne charge plus de modèle
Cause : demande de Lo (« comportement plus sain »). En 4.96, choisir une image lançait Florence-2 automatiquement, et le glisser-déposer aussi.
Maintenant : choisir ou déposer une image l'affiche seulement. Florence-2 ne se charge que sur action (rangée ENTRÉE). ▶ Générer reste refusé tant que Florence-2 n'est pas prêt, avec un message qui le dit. Le mécanisme d'attente (PENDING_IMG) est retiré.
Vérifié : build OK. Test headless : après choix d'une image, aucun worker Florence-2 n'est créé (phase idle), le message demande de charger Florence-2, pas d'erreur de page autre que l'artefact du test (#wizard retiré).
Non vérifié : sur téléphone.

## 4.97 : animations du panneau de chargement retirées
Cause : demande de Lo. Les barres animées du panneau de chargement (rayures défilantes, transition de largeur) sont retirées pour éliminer une source d'animation pendant le chargement. Rien d'autre n'est modifié.
Maintenant : la barre « indéterminée » reste affichée, sans défilement. Les barres de progression du panneau changent de taille sans transition.
Vérifié : build OK, `lvmv` ne figure plus dans le build. Les deux autres transitions de largeur (échelle et barre STG) hors panneau sont conservées.
Non vérifié : le plantage lui-même n'est pas corrigé par cette version. Test sur téléphone à faire.

## 4.96 : image choisie avec le bouton, avant Florence-2

- Cause : le bouton « Choisir une image » refusait le fichier tant que Florence-2 n'était pas chargé (message « Chargez d'abord Florence-2 »). Le dépôt avait été corrigé en 4.95, pas le bouton.
- Maintenant : l'image choisie attend, Florence-2 se charge, puis l'image est prête.
- Vérifié : build 4.96 ; image choisie sans Florence-2 : mise en attente, aucune erreur de page (Chromium headless).
- Non vérifié : sur téléphone réel, avec les vrais fichiers de Florence-2.

## 4.95 : image déposée pendant le chargement de Florence-2

- Cause : déposer une image sans Florence-2 chargé affichait « charger d'abord Florence-2 » et ne faisait rien.
- Maintenant : l'image est gardée, Florence-2 se charge tout seul, et la description commence dès qu'il est prêt.
- Vérifié : build 4.95 ; test de la file (test5) inchangé ; aucune erreur de page au démarrage.
- Non vérifié : dépôt d'une image sur téléphone, avec un vrai Florence-2.

## 4.94 : worker de modèle identique à la 4.40

- Constat (journaux de 20:49 à 21:18) : avec le worker actuel, Florence-2 puis SmolLM2 plantent pendant la création de session de SmolLM2 (5 essais sur 5). Avec le worker de la 4.40 (copie 4.93-D), les deux passent (2 essais sur 2) : Florence-2 en 8 à 9 s, SmolLM2 en 3 à 8 s.
- Maintenant : le worker de modèle (nexusSpecWorker) reprend le code de la 4.40 : pas de compteur d'octets, pas de file de lecture dans le worker, pas d'observation de la mémoire WASM, pas de journal ONNX verbeux, pas de relais de console.
- Conservé : la file du panneau, la carte par modèle, le journal, la libération d'un modèle de même type (4.92).
- Retiré : la progression détaillée par fichier et la mémoire WASM affichée dans la carte (elles dépendaient du worker ajouté).
- Vérifié : build 4.94, file de chargement (test5) inchangée, aucune erreur de page au démarrage.
- Non vérifié : sur téléphone réel, à reproduire deux fois.

## 4.92 : un modèle lourd à la fois, comme la 4.40

- Cause : sur téléphone, Florence-2 chargé puis SmolLM2 plante pendant la création de session de SmolLM2, dans les 5 essais (journaux 20:29 à 20:57). SmolLM2 seul passe.
- Maintenant : avant de charger un modèle de modalité (vision, voix), les autres modèles de modalité en mémoire sont libérés. Avant de charger le LLM, les modèles de modalité sont libérés. Comme la 4.40, qui ne garde qu'un modèle par type.
- Vérifié : build 4.92 ; libération de Florence-2 (fausse instance) en Chromium headless ; essai de la file (test5) inchangé.
- Non vérifié : sur téléphone réel. Le chargement réel des modèles n'est pas exécuté dans ce test.

## 4.90 : journal du moteur ONNX pendant le chargement

- Objectif : voir la dernière étape du moteur avant un plantage, sans ordinateur.
- Maintenant : les messages console du worker (transformers.js et ONNX Runtime) remontent dans le journal, dans la carte du modèle. ONNX Runtime passe en mode détaillé. Limite de 400 messages par chargement.
- Vérifié : build 4.90, Chromium headless : deux messages de test remontent dans le journal de la carte, sans erreur de page.
- Non vérifié : les messages réels d'ONNX Runtime sur téléphone (le moteur n'est pas exécuté dans ce test).

## 4.89 : panneau de chargement en cartes séparées, métriques et journal par modèle

- Maintenant : chaque chargement actif a sa propre carte : étapes, mémoire WASM du worker, poids lus, fichier en cours, mise en mémoire, temps écoulé et limite, et un journal propre (10 dernières lignes). La file d'attente reste en tête du panneau.
- Corrigé : le libellé d'un chargement en attente affichait « undefined ».
- Vérifié : build 4.89, Chromium headless : carte affichée avec mémoire WASM (482 Mo) et journal ; file et fin de chargement inchangées.
- Non vérifié : sur téléphone réel.

## 4.88 : correction de la file : un seul chargement démarre à la fois

- Cause (reproduite en test) : quand un chargement se terminait alors que la file contenait deux éléments, la file avançait deux fois. Le deuxième et le troisième chargement démarraient ensemble. C'est ce que montre le journal de 20:27:54 (Florence-2 et SmolLM2 démarrés à la même seconde).
- Maintenant : la file avance une seule fois par chargement terminé. La sécurité (chargement qui ne signale jamais sa fin) est dans le minuteur du panneau.
- Vérifié : build 4.88, Chromium headless : fin de MMS avec Florence et SmolLM2 en attente ; seul Florence démarre.
- Non vérifié : sur téléphone réel.

## 4.87 : diagnostic mémoire WASM pendant le chargement

- Objectif : trouver où la page s'arrête dans NEXUS, alors que les pages de test passent.
- Maintenant : chaque étape, chaque fichier lu et chaque jalon de lecture du journal indiquent la mémoire WASM observée dans le worker.
- Aucun changement de chargement dans cette version.
- Vérifié : build 4.87, Chromium headless : pas d'erreur de page au démarrage.
- Non vérifié : sur téléphone réel (le worker de modèle n'est pas exécuté dans ce test).

## 4.86 : lecture des fichiers de modèle un par un

- Cause probable : le worker de Florence-2 laissait transformers.js lire les 4 fichiers en même temps. Sur téléphone, les 4 lectures en parallèle, avec leurs copies, dépassent la mémoire. Les pages de test (lecture séquentielle à 1036 Mo, et lecture parallèle de 1036 Mo) passent, mais elles ne reproduisent pas la création de session de NEXUS.
- Maintenant : le worker lit les fichiers du modèle l'un après l'autre. Le fichier suivant ne commence qu'à la fin de la lecture du précédent. Un filet de sécurité de 5 minutes évite tout blocage.
- Vérifié : build 4.86 ; test du mécanisme isolé (ordre start/end/got) en Chromium headless.
- Non vérifié : le vrai chargement de Florence-2 dans le worker (transformers.js absent de l'environnement), et le téléphone.

## 4.85 : jalons de lecture dans le journal

- Cause : le journal indiquait le fichier ouvert, mais pas jusqu'où il avait été lu. Après un plantage, on ne savait donc pas si la page s'arrêtait au début ou à la fin de la lecture.
- Maintenant : chaque fichier note ses jalons de lecture (25, 50, 75, 100 %) avec les Mo lus et la taille totale.
- Vérifié : build 4.85, Chromium headless : les jalons sont écrits une fois chacun.
- Non vérifié : sur téléphone réel.

## 4.84 : file d'attente des chargements de modèles

- Cause : Florence-2 et SmolLM2 se chargeaient en même temps. Sur téléphone, les deux ensemble dépassent la mémoire, et la page est arrêtée (journal 4.83).
- Maintenant : un seul chargement à la fois. Les autres demandés passent en « en attente » dans le panneau, et démarrent dès que le précédent est terminé ou en erreur. Un chargement qui ne démarre rien (déjà chargé, fichiers absents) ne bloque pas la file.
- L'image Janus-Pro (sortie image) n'est pas encore dans la file.
- Vérifié : build 4.84, Chromium headless : deux chargements, le second attend la fin du premier, puis démarre ; la file se vide.
- Non vérifié : sur téléphone réel, pendant un vrai chargement.

## 4.83 : journal du chargement des modèles

- Cause : le chargement des modèles n'écrivait rien dans le journal, donc un plantage pendant le chargement ne laissait pas de trace.
- Maintenant : le journal note le début et la fin de chaque chargement (avec la limite et la durée), chaque étape (runtime, configuration, session), chaque fichier lu avec sa taille, et chaque worker créé. Les erreurs d'un worker sont aussi notées. Chaque entrée est écrite tout de suite : après un plantage, la dernière ligne indique l'étape ou le fichier en cours.
- Vérifié : build 4.83, Chromium headless : début, étape, fichier lu et fin en erreur apparaissent dans le journal.
- Non vérifié : sur téléphone réel, pendant un vrai chargement de modèle.

## 4.82 : journal des ressources et des workers

- Cause : le journal ne capturait que les exceptions de la page. Un échec de chargement de fichier, ou une erreur dans un worker (chargement des modèles), ne déclenchait pas ces événements et restait donc invisible.
- Maintenant : le journal enregistre aussi les ressources qui n'ont pas pu se charger (script, image, feuille de style, avec leur adresse), et les erreurs de chaque worker créé.
- Vérifié : build 4.82, Chromium headless : image introuvable et worker qui lève une exception, les deux apparaissent une seule fois dans le journal.
- Non vérifié : sur téléphone réel ; un échec silencieux sans erreur (page bloquée sans exception) reste invisible.

## 4.81 : journal persistant et téléchargeable

- Cause : le journal était seulement en mémoire. Après un plantage ou un rechargement, il ne restait rien.
- Maintenant : chaque entrée est écrite dans le stockage local du navigateur (synchrone), donc elle survit à un plantage, à un rechargement et à la fermeture de l'onglet. Au démarrage suivant, les entrées de la session précédente sont restaurées, et le bouton passe en rouge si elles contenaient une erreur.
- Nouveau bouton « Télécharger » : il enregistre le journal dans un fichier .txt (nexus-journal-AAAAMMJJ-HHMMSS.txt), utilisable sur téléphone.
- « Vider » efface aussi le journal sauvegardé.
- Vérifié : build 4.81, Chromium headless : erreur, fermeture de la page, rechargement : le journal est restauré et le bouton est rouge ; téléchargement du .txt contient l'erreur ; « Vider » remet à zéro.
- Non vérifié : téléchargement sur téléphone réel.

## 4.80 : gestion des erreurs et journal technique

- Cause : sur téléphone, une erreur au démarrage ne laissait aucune trace lisible à l'écran. Sans ordinateur, impossible de savoir ce qui échouait.
- Maintenant : un bouton « Journal (n) » en bas à droite ouvre le journal de la page. Il enregistre les erreurs non gérées, les promesses rejetées, et les messages console.error / console.warn. Il consigne aussi au démarrage l'état utile (protocole, WebAssembly, Worker, cœurs, navigateur). Le bouton « Copier » met tout le texte dans le presse-papiers.
- Le script de capture est chargé en premier, donc une erreur qui arrête le reste du démarrage est quand même enregistrée.
- Vérifié : build 4.80, Chromium headless, viewport téléphone : journal au démarrage, erreur console et exception capturées, panneau affiché avec message et pile.
- Non vérifié : affichage et copie sur téléphone réel ; erreurs des workers (non branchées dans cette version) ; le dialogue d'accueil (#wizard) peut recouvrir le bouton.

## 4.79 : panneau de chargement stable, tâches en parallèle

- Cause : le panneau était reconstruit à chaque message. Les barres de SmolLM2 et la liste de fichiers repartaient donc sans cesse, et le fichier en cours n'était pas attaché au bon modèle.
- Maintenant : chaque chargement (texte, voix, audio, image) a son propre état. Si plusieurs chargements tournent en parallèle, chacun s'affiche avec ses fichiers et leur progression. La vue n'est reconstruite que si la structure change ; les valeurs sont mises à jour sur place.
- Vérifié : build 4.79, Chromium headless : deux chargements en parallèle, progression par fichier, éléments du panneau conservés entre deux mises à jour.
- Non vérifié : chargement réel des poids ; affichage sur la machine de Lo.

## 4.78 : panneau de chargement refondu, file des modèles avec statut réel

- Cause : la liste reprenait l'état mémoire des modèles, pas leur place dans la file. Un modèle déjà chargé apparaissait comme traité, et SmolLM2 en cours apparaissait comme téléchargé.
- Maintenant : chaque modèle demandé est une tâche (en attente, en cours, terminé, erreur). Une seule tâche est en cours à la fois. Le panneau affiche le fichier exact que le worker ouvre, la progression de ce fichier, la mise en mémoire, et le temps écoulé avec sa limite.
- Vérifié : build 4.78, Chromium headless : statuts de la file (attente, en cours, terminé) et enchaînement des tâches.
- Non vérifié : chargement réel des poids.

## 4.77 : liste des modèles à traiter en tête du panneau de chargement

- Le panneau commence par la liste des modèles à traiter (texte, parole, voix, vision, image) avec leur état. La liste du bas est supprimée.
- Chaque modèle passe à son tour : étapes, progression des poids lus (Mo et %), mise en mémoire, puis le suivant.
- Vérifié : build 4.77, Chromium headless : liste en tête, plus de liste en bas.
- Non vérifié : chargement réel des poids.

## 4.76 : mise en mémoire commune : progression et métrique identiques pour texte, voix et image

- Cause : le worker LLM envoie des étapes et des octets lus, mais le worker voix, audio et image n'envoyait que le résultat. Le panneau de ces modèles affichait donc une autre métrique.
- Maintenant : le worker spécialisé envoie les mêmes messages (démarrage, runtime, configuration, poids lus octet par octet, session). Le panneau et la métrique sont les mêmes que pour le texte : étapes, barre des poids lus (Mo et %), temps écoulé et limite.
- Vérifié : build 4.76, Chromium headless : messages de progression reçus et affichés dans le panneau partagé (pourcentage de poids lus).
- Non vérifié : lecture réelle des poids Whisper, MMS-TTS et Florence-2 (non disponibles ici).

## 4.75 : chargement voix et audio, même visuel que le texte

- Cause : le panneau de chargement de Whisper, MMS-TTS et Florence-2 était une version simplifiée (titre, liste, secondes). Il n'avait ni les étapes, ni la barre de temps avec sa limite, ni le format du texte.
- Maintenant : ces chargements utilisent le même panneau que le LLM : mêmes étapes, même barre de temps et sa limite, même liste des modèles sélectionnés. Ils s'enchaînent dans ce panneau.
- Limite connue : le worker spécialisé n'envoie pas les octets lus. La barre de lecture reste « en attente » au lieu d'afficher une progression inventée.
- Vérifié : build 4.75, Chromium headless : chargements enchaînés dans le même panneau.
- Non vérifié : chargement réel des poids.

## 4.74 : la zone SVG est découpée dès le choix du mode

- Cause : la zone en deux colonnes (code, rendu) n'était créée qu'après une réponse du modèle. Sans session, rien n'apparaissait en mode Image · Vectorielle.
- Maintenant : dès que Vectorielle est choisi, la zone apparaît coupée en deux, avec « en attente » à droite. Elle garde le dernier code ou la dernière réponse, et disparaît en quittant le mode.
- Vérifié : build 4.74, Chromium headless : zone visible au choix du mode, disparaît hors mode.
- Non vérifié : génération SVG réelle.

## 4.73 : échelle RAM proportionnelle, popup enchaîné après le LLM, SVG découpé même sans SVG

- RAM/VRAM : l'échelle commune inclut la mémoire totale déclarée (navigator.deviceMemory). Les estimations des modèles spécialisés gardent ainsi une proportion réelle, au lieu de déborder.
- Popup : un chargement spécialisé mis en attente pendant le LLM reprend le panneau quand le LLM a fini. Whisper, MMS-TTS et Florence-2 s'enchaînent.
- SORTIE Image · Vectorielle : la consigne demande un bloc svg précis. Sans SVG valide, la carte reste découpée : à gauche le code reçu, à droite le motif de l'échec.
- Vérifié : build 4.73, Chromium headless : trois chargements enchaînés, reprise après le LLM, carte SVG découpée sans SVG.
- Non vérifié : le compteur « 1 au lieu de 3 » de Lo (non reproduit : la liste compte bien les trois modèles en test) ; génération SVG réelle.

## 4.72 : popup de chargement enchaîné, cartes SORTIE image et SVG

- Popup : les chargements de modèles spécialisés se suivent dans un même panneau. Il reste ouvert tant qu'un modèle charge, et liste tous les modèles sélectionnés.
- SORTIE Image · Vectorielle : la réponse du modèle est lue comme SVG (bloc <svg>). La carte est coupée en deux : code SVG à gauche, rendu avec nom, taille et téléchargement à droite. Sans <svg> dans la réponse, le message le dit.
- SORTIE Image · Matricielle : l'image s'affiche avec nom, taille, dimensions et téléchargement.
- Vérifié : build 4.72, Chromium headless : file d'attente du popup, carte SVG à deux colonnes avec lien de téléchargement, consigne SVG envoyée sans toucher à la saisie.
- Non vérifié : génération SVG réelle (le petit LLM peut ne pas produire de <svg>) ; Janus-Pro pour la carte matricielle ; chargement réel des poids.

## 4.71 : le mode Image est isolé, la description va dans SORTIE

- Choix de Lo : en mode Image, la description de Florence-2 est la sortie. Elle ne passe plus par le LLM de texte, qui ne voit pas les images.
- Maintenant : ▶ Générer décrit l'image avec Florence-2 et affiche la description dans SORTIE. Il n'exige pas de LLM chargé. Le mode Texte reste inchangé.
- Vérifié : build 4.71, Chromium headless : sans LLM, la description apparaît dans SORTIE et le LLM n'est pas appelé.
- Non vérifié : affichage réel avec le vrai Florence-2.

## 4.70 : la carte CPU montre Florence-2 pendant la description

- Cause : la carte CPU/GPU ne reliait ses cœurs et ses compteurs qu'au LLM. Pendant la description, Florence-2 n'avait donc aucune trace dans la carte.
- Maintenant : pendant le calcul de Florence-2, les cœurs pulsent (sans nombre de threads inventé, que le worker n'expose pas), et la ligne de la carte CPU indique « Florence-2 calcule sur le CPU (WASM) », avec la capacité WASM de son worker si elle est connue.
- Vérifié : build 4.70, Chromium headless : état « busy » de Florence-2 relevé par la carte, puis retiré.
- Non vérifié : affichage réel sur machine de Lo ; capacité WASM du worker Florence-2 (peut rester absente).

## 4.69 : la description d'image n'est plus recopiée en boucle

- Cause probable : le bloc envoyé au LLM était entre crochets, « [Image « nom » · description : …] ». Le petit LLM (SmolLM2) le prenait pour un format à reproduire et répétait « [Image 1] [Image 2] … » sans s'arrêter.
- Maintenant : une consigne en clair (description en anglais, puis « Résume cette image en une ou deux phrases en français, puis arrête-toi »). Aucun crochet. Le bloc est écrit une seule fois dans la saisie à chaque Générer ; rien n'est ajouté à chaque pas.
- Vérifié : build 4.69, Chromium headless : la demande envoyée contient une seule description, sans crochets.
- Non vérifié : la fin de génération réelle du LLM (le modèle n'est pas disponible ici).

## 4.68 : le popup de chargement liste tous les modèles sélectionnés

- Cause : le panneau de chargement ne décrivait que le LLM de texte (ses étapes). Les autres modèles (Whisper, MMS-TTS, Florence-2, Janus) n'apparaissaient pas.
- Maintenant : le panneau affiche la liste de tous les modèles sélectionnés dans PARAMÈTRES › Modalités, avec leur état réel (chargé, chargement, téléchargé, déchargé…). Il s'affiche aussi pendant le chargement de Whisper, MMS-TTS ou Florence-2.
- Vérifié : build 4.68, Chromium headless : panneau spécialisé affiché puis masqué.
- Non vérifié : chargement réel des poids.

## 4.67 : le mode Image ne reste plus actif sans Florence-2

- Cause probable : si Florence-2 était déchargé pendant que la boîte ENTRÉE était en mode Image, le mode restait Image (la boîte ne se remettait pas au texte à chaque rendu). Générer restait alors désactivé en mode texte.
- Maintenant : à chaque rendu, sans Florence-2 chargé, ENTRÉE repasse au texte, le texte mis de côté revient, et Générer est de nouveau actif.
- Vérifié : build 4.67, Chromium headless : mode Image puis déchargement de Florence-2 → mode Texte, Générer actif.
- Non vérifié : le cas exact signalé par Lo (mode « 1 · LLM direct + système natif ») ; réponse réelle du LLM.

## 4.66 : le récapitulatif des modèles en mémoire inclut le LLM

- Cause : le récapitulatif (PARAMÈTRES › Modalités) listait l'encodeur, Whisper, MMS-TTS, Florence-2 et Janus, mais jamais le LLM de texte, qui répond aussi en mode Image.
- Maintenant : le LLM chargé apparaît dans le récapitulatif, à côté des autres modèles.
- Vérifié : build 4.66, Chromium headless ; à confirmer par Lo sur le popup.
- Non vérifié : le popup exact que Lo voit (le panneau de chargement LLM ne liste que les étapes du LLM) ; vrai chargement.

## 4.65 : la sortie image n'est plus mélangée au texte masqué

- Cause : en mode Image, Générer ajoutait la description à l'ancien texte de la saisie, masqué mais toujours envoyé au LLM. Résultat : une réponse mêlée à l'ancien texte.
- Maintenant : seul le bloc de description part au LLM. Le texte mis de côté revient au passage en mode Texte, sans être envoyé en mode Image.
- L'animation CPU de 4.64 est conservée.
- Vérifié : build 4.65, Chromium headless, Florence-2 simulé : la demande envoyée contient uniquement le bloc image.
- Non vérifié : réponse réelle du LLM.

## 4.64 : la description d'une image anime le CPU pendant tout le calcul

- Cause : le paquet image partait une seule fois, au début (700 ms) ; ensuite aucun événement réel ne bougeait le CPU, et l'animation de la génération (cœurs, paquets) ne tourne que pendant un run du LLM. Pendant la description, seule l'étiquette « description en cours » changeait.
- Maintenant : tant que Florence-2 calcule, un paquet image part de ENTRÉE vers la case CPU toutes les 0,9 s, la case CPU s'allume (« calc »), et le compteur de secondes réelles s'affiche. Le paquet de retour vers la saisie part à la fin.
- Vérifié : build 4.64, Chromium headless, Florence-2 simulé lent (2,5 s) : paquets répétés pendant le calcul, case CPU allumée puis éteinte.
- Non vérifié : chevauchement de SORTIE signalé par Lo (non reproduit à 1366 et 1000 px par mesure des boîtes) ; vrai Florence-2.

## 4.63 : animation CPU/GPU pendant la description d'une image

- Cause : la description Florence-2 tournait sans paquet animé : seul « description en cours » s'affichait.
- Le paquet image part de ENTRÉE vers la case CPU (WASM) au lancement du calcul, puis la description revient vers la saisie à la fin : même tracé que pour le texte.
- Vérifié : build 4.63, Chromium headless, Florence-2 simulé : les deux paquets sont tracés dans l'ordre.
- Non vérifié : animation sur un vrai calcul Florence-2.

## 4.62 : mode Image complet dans ENTRÉE, de l'aperçu à la sortie

- Cause : l'image était décrite dès le choix, la zone de texte restait visible en mode image, et l'état « description en cours » pouvait rester affiché.
- ENTRÉE a trois modes : ⌨ Texte, 🎙 Son, 🖼 Image. En mode Image, la zone de texte est masquée et la boîte propose « Choisir une image ».
- Une image choisie affiche son aperçu, son nom et ses dimensions. ▶ Générer est actif (si un LLM est prêt). Rien n'est calculé avant ce clic.
- ▶ Générer décrit l'image avec Florence-2 (en anglais), ajoute la description au message, puis lance la génération avec le même chemin d'animation et la même sortie SORTIE que pour le texte.
- L'état de description se termine toujours (prêt ou erreur) et libère le bouton : plus de « description en cours » figé. Le texte saisi est mis de côté en mode Image et rendu au retour en mode Texte.
- Le son (4.61) ne change pas.
- Vérifié : build 4.62, Chromium headless, Florence-2 simulé (même file d'attente que le vrai worker), LLM simulé par la fonction d'envoi. Suite : aperçu, Générer, description, envoi, erreur de Florence-2, retour au texte. Sans erreur de page.
- Non vérifié : avec les vrais Florence-2 et LLM ; la durée réelle de la description ; le son.

## 4.61 : un son ou une image choisi dans ENTRÉE part sans attendre « Générer »

- Cause : le son ou l'image choisi était converti en texte dans un petit bandeau sous la rangée ENTRÉE, puis restait en attente d'un clic sur « Générer ». La boîte ENTRÉE ne montrait pas le média.
- La boîte ENTRÉE s'adapte au média : titre « 🎙 ENTRÉE · son » ou « 🖼 ENTRÉE · image », lecteur audio ou aperçu de l'image, nom, durée ou dimensions, état (décodage, transcription ou description, prêt, erreur). ✕ retire le média et rend la boîte au texte.
- Dès que le texte du média est prêt, la demande part au LLM si une session est prête et que « envoyer dès que prêt » est coché (coché par défaut, mémorisé). Sinon le texte reste modifiable et l'état dit quoi faire (▶ Envoyer au LLM, ou charger un modèle de texte).
- Un son ou une image peut aussi être déposé sur la boîte ENTRÉE.
- Vérifié : build 4.61, Chromium headless, workers Whisper et Florence-2 factices, vrai fichier WAV et vrai PNG, sans erreur de page. Image sans LLM : aperçu, titre image, description dans la saisie, rien envoyé. Son avec LLM prêt (simulé) : lecteur, titre son, transcription envoyée une fois. ✕ : boîte revenue au texte.
- Non vérifié : avec les vrais Whisper, Florence-2 et LLM sur la machine de Lo ; micro réel ; glisser-déposer.

## 4.60 : la voix est libérée quand la sortie passe en Texte

- Cause : le choix SORTIE (Texte, Son, Image) ne changeait que l'affichage. MMS-TTS restait chargé, et la voix était même calculée automatiquement après chaque réponse en sortie Texte.
- Quitter la sortie Son décharge MMS-TTS (worker terminé, mémoire WASM rendue au système) et retire le lecteur audio. Si une synthèse est en cours, le déchargement se fait dès son résultat, sans lecteur. Les fichiers restent sur le disque ; « charger » le remet en mémoire en sortie Son.
- La lecture automatique après une réponse n'a lieu qu'en sortie Son.
- Vérifié : build 4.60, Chromium headless, worker MMS-TTS factice, sans erreur de page. Son → lecteur créé ; clic Texte → worker terminé, lecteur retiré, cellule RAM masquée. Lecture automatique en sortie Texte : rien lancé. Clic Texte pendant une synthèse : modèle gardé jusqu'au résultat, puis déchargé, sans lecteur.
- Non vérifié : avec le vrai MMS-TTS sur la machine de Lo.

## 4.59 : chargement des gros modèles (Qwen) et visuel de mise en mémoire

- Délai de chargement du LLM : 600 s + 1 s par Mo de fichiers .onnx du pack (au lieu de 180 s fixes). Le message d'erreur dit le temps réellement attendu, la limite, la taille des poids et l'étape en cours.
- Panneau « Chargement » affiché pendant la mise en mémoire, à partir des messages réels du worker : worker démarré, config.json lu, runtime WASM validé, Transformers.js importé, lecture des poids (octets lus / total, OBS, depuis progress_callback), création de la session ONNX (bande animée, avancement non exposé : N.D.), capacité WASM relevée, temps écoulé sur la limite.
- Le worker transmet désormais loaded et total des événements de progression de Transformers.js.
- Vérifié : build 4.59, Chromium headless à 1366 et 1860 px, sans erreur de page. Worker factice (poids .onnx de 483 Mo) : étapes cochées dans l'ordre, lecture à 62 % puis 100 %, bande animée pendant la session, capacité WASM 268,44 Mo affichée, limite 1 083 s. Délai réduit à 2 s pour le test : message « Initialisation interrompue après 2 s d'attente (limite …) · étape en cours : … » et panneau masqué.
- Non vérifié : chargement réel de Qwen et durée réelle de la création de session sur la machine de Lo.

## 4.58 : poids estimés de MMS-TTS dessinés dans la barre RAM

- Barre RAM (épaisse, données identifiées) : segment hachuré bleu après Poids, de largeur proportionnelle aux poids estimés des modèles spécialisés chargés (taille des .onnx chargés en fp32), à la même échelle que Poids, K/V et IDs. Les hachures et la légende disent « estimé (EST), autre worker ».
- L'échelle inclut ce segment : la barre ne déborde pas. Le marqueur fixe de 6 px ne reste que pour un modèle chargé sans estimation possible.
- Vérifié : build 4.58, Chromium headless à 1366 et 1860 px, sans erreur de page. LLM simulé (Poids 182,4 Mo, WASM 913,05 Mo) + MMS-TTS simulé (model.onnx 134,5 Mo) : Poids 261 px et hachures 193 px sur 1308 px à 1366 (360 et 265 sur 1802 à 1860), soit 20 % et 14,7 %, conformes à 182,4 et 134,5 sur 913,05 Mo. MMS-TTS seul : hachures sur toute la barre.
- Non vérifié : chargement réel de MMS-TTS (huggingface.co inaccessible depuis le conteneur).

## 4.57 : mémoire de MMS-TTS affichée dans la fenêtre Mémoire

- Fenêtre « Mémoire · alloué, observé, estimé » : nouvelle section « 4 · Modèles spécialisés en mémoire », une table par modèle chargé (MMS-TTS, Whisper, Florence-2), car chaque modèle a son propre worker, séparé du worker LLM.
- Pour chaque modèle : capacité WASM du worker (OBS, alloué, relevée au « ready » et à chaque résultat), mémoire WASM ajoutée pendant le chargement (OBS, delta), poids en RAM (EST : taille des fichiers .onnx, chargés en fp32 donc 4 o par paramètre dans le fichier comme en mémoire), fichiers téléchargés (OBS), activations et buffers (N.D.).
- Cellule et marqueur RAM : sans delta relevé, la valeur estimée « poids en RAM ≈ … (estimé) » remplace « mémoire chargée non mesurée ». Aucune valeur sans fichier ni relevé.
- Mesures (registre) : trois lignes par modèle spécialisé chargé, avec leur nature.
- Source choisie : le delta WASM mesuré (déjà relevé en 4.56) reste la valeur principale ; l'estimation sur les .onnx sert de repère et de valeur de secours. Le comptage des initialiseurs par le runtime n'est pas possible : ONNX Runtime Web ne l'expose pas.
- Vérifié : build 4.57, chargement file:// sans erreur de page dans Chromium headless ; MMS-TTS simulé (worker factice, model.onnx factice de 145,4 Mo) : avec un relevé WASM de 398,46 Mo, la section 4 affiche capacité 398,46 Mo (OBS), delta 398,46 Mo (OBS), poids ≈ 145,4 Mo (EST) ; sans relevé, delta et capacité « non relevée » (N.D.) et la cellule RAM affiche « poids en RAM ≈ 145,4 Mo (estimé) ».
- Non vérifié : chargement réel de MMS-TTS et valeur réelle du delta (huggingface.co inaccessible depuis le conteneur).

## 4.56 : modèles spécialisés visibles dans la RAM

- Cellule « Modèles spécialisés » dans la rangée RAM, visible seulement quand un modèle est chargé : « chargé » et le backend réel (WASM · CPU ; WebGPU · GPU pour Janus-Pro-1B). Aucune taille inventée.
- Marqueur après Poids dans la barre RAM, à largeur fixe de 6 px, taille non mesurée (légende le précise). La place du marqueur est réservée pour qu'un Poids à 100 % ne le repousse pas hors de la barre.
- PARAMÈTRES › Modalités à nouveau rendu après le retrait de la zone cockpit MODÈLES SPÉCIALISÉS.
- Mémoire WASM ajoutée au chargement du modèle vocal : delta mesuré par le worker (WebAssembly.Memory, avant/après le chargement). Il peut inclure d'autres allocations ; sans delta, « non mesurée ».
- Taille réelle affichée à côté du modèle : « téléchargée (mesurée) », à partir de la taille des fichiers stockés (File.size). La mémoire chargée reste « non mesurée ».
- Vérifié : build 4.56, chargement file:// sans erreur de page dans Chromium headless ; MMS-TTS simulé comme chargé : marqueur dans la barre à 1366 px et 1860 px (x 1331 à 1337 et 1825 à 1831, barre finissant à 1332 et 1832).
- Non vérifié : chargement réel de MMS-TTS (huggingface.co inaccessible depuis le conteneur).

## 4.55 : MMS-TTS visible dans la carte RAM

- La note « modèles spécialisés en mémoire » (MMS-TTS, Whisper, Florence-2, encodeur, Janus-Pro-1B) est sur la ligne visible sous le titre de la carte RAM. Avant, elle était coupée dans la ligne d'en-tête.
- Backend réel affiché : WASM = CPU, WebGPU = GPU (Janus-Pro-1B uniquement).
- Cellule « Modèles spécialisés » dans la rangée RAM, visible seulement quand un modèle est chargé : « chargé » et le backend réel (WASM · CPU, WebGPU · GPU pour Janus-Pro-1B). Aucune taille inventée.
- Vérifié : build 4.55, chargement sans erreur de page dans Chromium headless, ligne contrôlée avec un MMS-TTS simulé comme chargé.
- Non vérifié : chargement réel de MMS-TTS (huggingface.co inaccessible depuis le conteneur).

## 4.54 : liaisons animées et parole de sortie

- Liaisons animées TEXTE → TOKENS → CONTEXTE → ENTRÉE entre les étages du passage, et liaisons entre étages.
- Accusé d'arrêt, budget RAG, passages exclus et prompt image animés à partir d'événements réels.
- Parole de sortie visible en RAM/CPU avec lecture automatique ; zone modèles retirée du cockpit.
- PARAMÈTRES › Modalités à nouveau rendu après le retrait de la zone cockpit.
- Vérifié : build 4.54, chargement sans erreur de page dans Chromium headless.
- Non vérifié : inférence réelle (huggingface.co inaccessible depuis le conteneur).

## 4.53 : correction de l'animation « table W_emb »

- `08-animateur.js` l. 69 : le commentaire `// 4.52` avalait l'attente `await W(450)` et les `hit('wbEmb')` / `hit('stEmb', 'live')`. Ces appels sont sortis du commentaire : l'étape « table W_emb » attend maintenant et fait son flash, et les étapes suivantes ne s'enchaînent plus trop tôt.
- Aucun libellé, chemin ni valeur modifié.
- Vérifié : build 4.53, syntaxe OK, chargement sans erreur console dans Chromium headless.
- Non vérifié : inférence réelle (huggingface.co inaccessible depuis le conteneur).

## 4.52 : flux moteur lisibles (tailles, libellés du moteur)

- Passe moteur : chaque étape montre sa taille lue dans `config.json` (table d'embedding × d, tête × V × d, couches ×L).
- Le choix du jeton s'affiche « ID N choisi », puis « ID N → entrée suivante » lorsque l'ID repart dans le contexte.
- Les logits deviennent « V logits → choix ».
- Trajets des paquets : ligne la plus courte du centre du bloc de départ au centre du bloc d'arrivée.
- Aucune inférence simulée n'est présentée comme réelle : les libellés viennent des événements reçus du worker.
- Vérifié : build 4.52, syntaxe OK, étiquettes contrôlées dans Chromium headless sur un événement simulé.
- Non vérifié : chargement réel de modèle (huggingface.co inaccessible depuis le conteneur).

## 4.51 : flux lisibles (étiquettes visibles, chemins multimodaux réels)

- Les paquets affichent leur étiquette (texte court, compté) au lieu d'une simple pastille : on lit ce qui circule.
- Nouveaux chemins, tirés uniquement de résultats réels : parole transcrite → ENTRÉE (nombre de mots), image décrite → ENTRÉE (nombre de mots), texte de SORTIE → voix (nombre de caractères). Chaque ligne de Modalités et chaque carte a un identifiant pour le chemin.
- La carte Inférence et son ordre (ENTRÉE → tokens → contexte → passage → calcul → sortie) ne changent pas.

## 4.50 : chiffre de situation cliquable

- Le chiffre de Situation (PARAMÈTRES) ouvre la fenêtre de situation, comme le bouton ?. Clavier : Entrée ou Espace. Aucun changement de taille.

## 4.49 : charger ou libérer un modèle type par type

- Chaque ligne de PARAMÈTRES › Modalités a son bouton ▶ (charger ce modèle) ou ⏏ (le libérer). Avant, seul ▶ « Charger la sélection » existait, et il chargeait tous les types à la fois.
- Dans la carte étroite, l'état de la ligne est un point coloré ; le mot (téléchargé, chargé…) est dans l'infobulle.

## 4.48 : cinq boutons sur une ligne, titre et icône d'onglet

- Les cinq boutons d'action de PARAMÈTRES (⏏ ▶ ↓ ⚙ ✦) sont sur une seule ligne, même taille (24 px).
- Le titre de l'onglet reprend la version du fichier VERSION (il affichait 1.4).
- Icône d'onglet : losange NEXUS en SVG intégré.

## 4.47 : boutons de la carte uniformes, icônes

- Tous les boutons de PARAMÈTRES ont la même taille (26 px) et la même police. Les libellés longs deviennent des icônes avec infobulle et aria-label : Décharger tout (⏏), Charger la sélection (▶), Téléchargement (↓), Préférences (⚙), Assistant (✦).
- Les listes du Calcul ont la même hauteur que les boutons.

## 4.46 : Paramètres allégé (MODÈLE retiré, zone Calcul uniforme)

- Le bloc MODÈLE (Charger, Gérer) n'est plus affiché. Charger le LLM se fait par « Charger la sélection » (Modalités), Décharger par « Décharger tout », et le stockage reste dans la carte STOCKAGE.
- Zone Calcul réduite : listes et boutons à la même hauteur et la même police.

## 4.45 : MODÈLE sans liste, les modèles restent dans MODALITÉS

- PARAMÈTRES › MODÈLE n'affiche plus la liste des modèles ni la ligne Runtime : ces informations sont dans MODALITÉS.
- Charger et Gérer restent : Charger lance ou libère le LLM actif, Gérer ouvre le stockage.

## 4.44 : Modalités compactes (icônes, clic pour changer)

- Les listes déroulantes de PARAMÈTRES › Modalités sont remplacées par une ligne par type : icône, nom court du modèle, état réel.
- Un clic passe au modèle suivant (aucun → modèles téléchargés → aucun). Texte reste sur un LLM. Libellé complet en infobulle et en aria-label.

## 4.43 : mise en page de la vue Inférence et trajets des paquets

- La vue Inférence passe en colonne : la carte CPU/GPU, qui grandit en mode GPU, ne recouvre plus le bloc SORTIE.
- Les trajets animés entre entrées, modèles et moteur descendent dans la gouttière de la page et passent dans les espaces entre blocs, sans traverser les cartes.

## 4.42 : « aucun » par modalité, Décharger tout, Charger la sélection

- Chaque type multimodal (Parole, Voix, Vision, Image) peut être réglé sur « aucun ». Dans ce cas rien n'est chargé pour ce type. Texte garde toujours un LLM.
- « Décharger tout » libère le LLM, l'encodeur et toutes les modalités.
- « Charger la sélection » charge les modèles choisis qui ne sont pas encore en mémoire.

## 4.41 : Texte dans PARAMÈTRES › Modalités

- Ligne « Texte » ajoutée en tête de Modalités, comme les autres types. Elle affiche le LLM actif et son état réel (absent, téléchargé, chargé, en cours).
- Le choix de la ligne Texte est le même que celui du LLM actif. Il est bloqué quand un modèle est chargé ou occupé : décharger d'abord.

## 4.40 : plusieurs modèles multimodaux chargés ensemble, un choix par type

- PARAMÈTRES › Modalités : un modèle par type (Parole, Voix, Vision, Image). Une liste ne propose que les modèles entièrement téléchargés ; sinon « aucun ».
- Changer de modèle pour un type libère celui qui était en mémoire pour ce type.
- Chaque modèle affiche son état réel : absent, téléchargé, chargé, en cours (calcul), déchargé, erreur. « en cours » vient du worker en train de calculer, rien n'est simulé.
- La carte MODÈLES SPÉCIALISÉS reprend le même état, avec une bordure animée pendant un calcul.
- Florence-2 : la liste de fichiers de 4.39 contenait `processor_config.json` (404 sur le dépôt). La correction est dans le source depuis 4.38 (PR 38) ; 4.39 ne l'incluait pas encore. 4.40 est reconstruite à partir du source corrigé.

### Vérification

- Build 4.40 OK, script inline sans erreur de syntaxe (`node --check`).
- Chromium headless : page chargée sans erreur JS ni console, carte PARAMÈTRES affichée (4 types, tous « absent »).
- **Non testé** : chargement réel de Whisper, MMS-TTS, Florence-2 ou Janus. huggingface.co est inaccessible depuis le conteneur. Voir `/mnt/project-files/nexus-multimodal/proof-multimodal-multi-load.md`.

## 4.38 : sortie Image dans la boîte SORTIE (matricielle et vectorielle)

- SORTIE propose Texte, Son, Image. Image ouvre deux sous-modes : Matricielle (pixels, PNG) et Vectorielle (SVG). Le choix d'affichage ne change pas le calcul du modèle de langage (`src/js/36-modalites.js`).
- Matricielle : la voie Janus-Pro-1B (WebGPU) de 4.37 est inchangée. Emplacement réservé pour un petit modèle CPU, marqué « non branché ».
- Vectorielle (`src/js/39-sortie-svg.js`) : valide, nettoie (scripts, gestionnaires, liens externes retirés) puis affiche le rendu et le code d'un SVG collé dans la saisie. Emplacement réservé pour un générateur SVG, marqué « non branché ». Rien n'est généré ni simulé.

### Vérification

- Build 4.38 OK. Tests unitaires existants (`tests/outils`, `tests/instructions`) : OK.
- Chromium headless : chargement sans erreur de page (4.37 et 4.38), bascule Texte / Son / Image / Matricielle / Vectorielle, rendu d'un SVG avec `<script>` et `onload` (retirés), SVG cassé refusé avec la raison.
- **Non testé** : génération Janus réelle (huggingface.co inaccessible depuis le conteneur, WebGPU absent).

## 4.34 : vues Vecteurs et SQL (intégration des prototypes Vector Lab 0.4 et SQL Lab)

- **Vecteurs** (`src/js/34-vector-lab.js`) : base vectorielle explorable. Sources : index NEXUS réel (passages et vecteurs, groupés par document ou collection), textes encodés dans la vue par l'encodeur NEXUS (rôle « passage »), import/export JSON avec la signature de l'encodeur, démo synthétique marquée ILL. Projection ACP 2D/3D, voisins (cosinus ou euclidienne), recherche par mots, par vecteur collé ou par le sens (question encodée en rôle « requête »).
- Un seul encodeur par base : la recherche par le sens est refusée, avec la raison, si la base vient d'un autre encodeur (même règle `sameSig` que l'index) ou si elle est synthétique. L'API `NexusVectorLab.setEmbedder` du prototype est conservée.
- **SQL** (`src/js/35-sql-lab.js`) : SQLite dans la page (sql.js 1.17.0). Le moteur `sql-wasm-inline.js` est un outil optionnel comme PDF et OCR : téléchargé sur clic ou importé, contrôlé par taille et SHA-256, rangé dans `outils/`. « Données NEXUS » copie collections, documents, passages (vecteurs en BLOB float32) et vecteurs de la vue Vecteurs. Fonctions SQL ajoutées : `cosine`, `dot`, `dims`, `vec_json`. « Vectoriser une question » range la question encodée dans la table `requete` : le RAG s'écrit en une requête. Lecture seule par défaut (`PRAGMA query_only`), exemples commentés, export .db/CSV, sauvegarde IndexedDB.
- Corrections par rapport aux prototypes : une requête sans ligne affiche « 0 ligne » au lieu de « instruction exécutée », export qui ré-enregistre les fonctions SQL (sql.js les retire), CSV de chaque résultat, vecteurs stockés en Float32Array, aucune boîte `prompt()`, aucune balise `<script>` vers un fichier absent.
- Onglet traduit en anglais : « Vectors » (clé `ui.v434_vecteurs`). Le reste des deux vues est en français, comme les vues 4.2x.

### Vérification

- Chargement headless (Chromium) : les 11 onglets s'ouvrent, aucune erreur de page. Vecteurs : démo, recherche par mots, voisins. SQL : import et contrôle de `sql-wasm-inline.js`, activation, Données NEXUS, `cosine`/`dims`/`vec_json`, refus d'écriture en lecture seule, 4 exemples.
- Chemin encodeur testé avec un encodeur factice (vecteurs calculés dans la page) : encodage, recherche par le sens, refus sur la démo, question vectorisée dans SQL. **Non testé avec MiniLM réel** ni avec un index réel.

## 4.1 : réorganisation du dépôt et build HTML unique

- Dépôt réorganisé : `src/` (CSS, JS, gabarit), `build/`, `i18n/`, `tests/`, `docs/`, `versions/`, `samples/`, `outils/`, `dist/`.
- Décomposition de `nexus-v4.1.html` en 6 fichiers CSS et 26 fichiers JS, par section du code d'origine. La fusion par `build/build.py` reproduit le fichier 4.1 **octet pour octet** (SHA-256 `6970aa3b4d59ea0d284a4d974f718f3fa48ab5c7b1eee773569a4606b256ad01`).
- Ajout de `build/build.py` : fusion des sources en un HTML unique, sans transformation.
- Toutes les versions HTML de 0.12 à 4.1 conservées dans `versions/html/`. `nexus-v1.2.html` et ses documents déplacés depuis la racine.
- Fonctionnement de la 4.1 inchangé (phase 1 du cockpit : 3 bandes, 5 cartes).

### Tests exécutés pour cette version

| Suite | Résultat | Remarque |
|---|---|---|
| recette40-v41 (collections, RAG, outils, migration, persistance) | 34 / 34 | PDF de test de substitution (voir ci-dessous) |
| recette312-v41 (CPU/GPU, encodeur) | 28 / 28 | GPU logiciel uniquement |
| ui41 (affichage, anglais) | 29 / 36 | 6 échecs à 1000 px : en-tête de 1 216 px, déjà présent en 4.0 (non corrigé). 1 faux positif : « NON-PARAMETRIC » contient « non ». |

Le PDF utilisé par recette40 (`cours-electrotechnique.pdf`) n'est plus disponible dans le projet. Il a été remplacé par un PDF généré de 3 pages et environ 1 750 caractères, qui satisfait les mêmes contrôles. Les résultats de recette40 avec ce substitut ne sont donc pas strictement ceux de la base d'origine.
