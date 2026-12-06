# NEXUS v0.12 : rapport de revue

Prototype revu : `nexus-v0.11.html` (SmolLM2-135M-Instruct q4, Transformers.js 3.8.1, ONNX/WASM, CPU, dans un worker).
Livrable : `nexus-v0.12.html`, un seul fichier, qui s'utilise comme avant (mêmes fichiers locaux, même import).

## 1. Confrontation à la théorie

| # | Ce que montrait la v0.11 | Ce que dit la théorie / le code réel | Correction v0.12 |
|---|---|---|---|
| 1 | Réglage `top_p: 0.9` envoyé au moteur | **Transformers.js 3.8.1 ignore top-p** : `TopPLogitsWarper` est en commentaire « TODO » dans `models.js`. Seuls température et top-k agissaient. | NEXUS applique lui-même le filtrage nucleus (Holtzman et al., 2020) dans une sonde de logits. |
| 2 | `repetition_penalty 1.15` et `no_repeat_ngram_size 3` codés en dur, invisibles | Ce sont des filtres qui modifient la distribution du modèle. Interdire tout trigramme répété bloque aussi des répétitions normales (« of the… », listes, code). La pénalité porte aussi sur les tokens de la question. | Tous les paramètres sont visibles et réglables. n-gramme désactivé par défaut, pénalité 1,1, T = 0,2 et top-p 0,9 (valeurs de la fiche SmolLM2), top-k 50 (défaut de la bibliothèque). |
| 3 | « Logits → ID » : boîte noire | Le modèle produit une **distribution** (softmax sur 49 152 logits) ; le token est ensuite choisi (argmax ou tirage). C'est le point clé pour comprendre la variabilité et les erreurs. | Nouveau panneau « Softmax → choix du token » : vraies probabilités des 8 meilleurs candidats à chaque pas, token choisi, candidats exclus par top-k/top-p, entropie, historique des 40 derniers tokens. |
| 4 | Tokenizer : 12 derniers IDs bruts | Avant la tokenisation, le message est inséré dans le **gabarit de conversation** (balises `<\|im_start\|>`, message système implicite). Le découpage est en sous-mots BPE (Sennrich et al., 2016), pas en mots. | Popup qui montre le texte réellement envoyé et le découpage complet en tokens colorés (morceau + ID, tokens spéciaux encadrés). Même chose en sortie. |
| 5 | « Transformer » : un seul bloc | Il manque les embeddings, la pile de N blocs (attention causale + MLP, connexions résiduelles), RoPE, GQA et la projection finale vers le vocabulaire (Vaswani et al., 2017). | Étape renommée « Embeddings → Transformer → logits » et rendue cliquable : architecture lue dans `config.json` (30 couches, 576 dim, 9 têtes dont 3 K/V en GQA, vocabulaire 49 152, 8 192 positions, embeddings liés), avec l'explication prefill / décodage. |
| 6 | RAM : un compartiment « Contexte » estimé à **16 octets/token** | Valeur inventée, en contradiction avec la promesse « aucune valeur simulée ». Le contexte n'a pas de zone mémoire propre : son coût, c'est le **cache KV**. | Compartiment supprimé. La fenêtre de contexte est présentée comme une jauge de positions. |
| 7 | Cache KV estimé en FP16 | Le modèle q4 quantifie les **poids** ; les activations et le cache KV restent en FP32. | Estimation en FP32 (2 × 30 × 3 × 64 × 4 o ≈ 46 Ko par token), avec la formule affichée et la mention « estimation ». |
| 8 | Débit t/s = tokens / temps total | Ce calcul mélange le **prefill** (lecture parallèle de l'entrée) et le **décodage** (un passage par token). Ce sont deux régimes différents. | Affichage séparé : « 1er token » (latence du prefill) et débit de décodage = (n − 1) / temps depuis le 1er token. |
| 9 | Rien sur l'apprentissage | Le public confond souvent utilisation et apprentissage. Les poids sont figés à l'inférence (pré-entraînement sur ~2 000 milliards de tokens, puis SFT et DPO pour SmolLM2). | Bouton « ? Comprendre » : le parcours en 9 étapes (gabarit, tokens, embeddings, blocs, softmax, échantillonnage, boucle, entraînement, limites), avec les sources. |
| 10 | Le modèle semble « discuter » | Chaque requête est indépendante : aucun historique n'est renvoyé, donc le modèle n'a pas de mémoire. SmolLM2 est surtout entraîné en anglais. | C'est dit dans la théorie et dans l'indication du champ d'entrée. |

## 2. Bugs corrigés

- Le `<script>` était placé **après `</html>`** (HTML invalide, toléré par les navigateurs).
- L'état CPU (« Calcul en cours / Veille ») ne s'affichait jamais : le sélecteur `span:last-child` visait `#cpuValue`, qui est masqué.
- Les compartiments Poids / KV / Activations clignotaient : `updateMemoryParts()` remettait « Non mesuré » à chaque rafraîchissement, par-dessus les valeurs de `renderRam()`.
- Après un échec de chargement, l'interface restait en mode « chargement », avec le champ d'entrée désactivé.
- Le bouton ■ (Arrêter) déchargeait le modèle sans rien dire. Fermer le worker reste le seul moyen d'interrompre le calcul WASM, mais la v0.12 recharge le modèle automatiquement et garde le texte déjà produit.
- Le bouton ↺ (Effacer) ne vidait pas les IDs d'entrée et de sortie.
- Le compteur de contexte affichait « 0 / 2048 » au démarrage alors que la vraie limite est 8 192 : il affiche maintenant « — » tant que la limite n'est pas lue.
- Le worker était une chaîne de 4 000 caractères échappés : il est maintenant écrit comme une vraie fonction, sérialisée au lancement (même comportement, mais lisible).
- Suppression de `drawLegacy()` (code mort de la v0.8).

## 3. Vérifications faites

- La sonde de logits a été testée seule sous Node avec des logits connus : probabilités, top-p, masquage à −∞ et reconstitution des logits sont corrects.
- L'interface a été testée dans Chromium avec un **worker simulé** reprenant le protocole réel : chargement, génération, popups, réglages, arrêter + recharger, effacer, écran étroit. Aucune erreur console.
- **Non testé : l'inférence réelle avec SmolLM2.** Le réseau de mon environnement bloque huggingface.co et jsdelivr. L'API utilisée (`logits_processor`, `TextStreamer.token_callback_function`, `convert_ids_to_tokens`) a été vérifiée dans le code source de Transformers.js 3.8.1. À valider de votre côté avec vos fichiers locaux.

## 4. Sources

- Vaswani et al., *Attention Is All You Need*, 2017. arXiv:1706.03762
- Sennrich et al., *Subword Units* (BPE), 2016. arXiv:1508.07909
- Su et al., *RoFormer* (RoPE), 2021. arXiv:2104.09864
- Ainslie et al., *GQA*, 2023. arXiv:2305.13245
- Holtzman et al., *The Curious Case of Neural Text Degeneration* (top-p), 2020. arXiv:1904.09751
- Allal et al., *SmolLM2*, 2025. arXiv:2502.02737
- Fiche et config de SmolLM2-135M-Instruct : https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct
- Code de Transformers.js 3.8.1 (paquet npm) : `src/models.js` (`_get_logits_processor`), `src/generation/logits_sampler.js`

## 5. Pistes pour la v0.13

- Une carte d'attention (`output_attentions`) pour montrer quels tokens chaque nouveau token « regarde ».
- Un mode « pas à pas » qui met la génération en pause à chaque token.
- Un historique de conversation, pour montrer que la « mémoire » n'est que du texte renvoyé dans le contexte.
