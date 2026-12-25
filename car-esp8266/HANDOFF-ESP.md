# Voiture ESP8266 : document de reprise pour le développement de la partie ESP

Ce document résume ce qui est fait, ce qui reste à faire et ce qui manque, pour la personne qui développe la partie ESP8266 de la voiture. Il s'appuie sur les fichiers de ce dossier :

- `README.md` : organisation du dossier.
- `conception/conception-breadboard.md` : schémas, câblage, composants, questions ouvertes (référence détaillée).
- `firmware/etape1_csv/etape1_csv.ino` : premier firmware (étape 1).

> **Mise à jour du 2026-12-25.** Le firmware `firmware/nexus_robot/` (version 2) couvre les étapes suivantes : commande des moteurs en PWM, lecture des LDR sans blocage, codage des colonnes `commande_*` (en %, direction positive = droite), page web et IA. Son README fait foi. Le reste de ce document décrit l'étape 1 et le matériel ; les mesures du § 5.3 restent à faire.

Tout ce qui est écrit ici est tiré de ces fichiers ou du code NEXUS. Quand une information manque, c'est signalé.

---

## 1. Rôle de l'ESP8266

L'ESP8266 est le microcontrôleur de la voiture. Il a trois rôles :

1. Lire deux photorésistances (LDR), une à gauche et une à droite.
2. Commander deux moteurs DC : la traction (avant/arrière) et la direction (gauche/droite, à ressort de rappel), par deux ponts en H discrets.
3. Envoyer ses mesures en CSV sur la liaison série USB, pour qu'elles soient exploitées dans NEXUS.

Aujourd'hui, seule l'étape 1 est écrite : lecture des capteurs et envoi des mesures. Les moteurs restent à l'arrêt.

---

## 2. Matériel, câblage et composants

Le détail complet (schémas ASCII, calculs, liste de composants) est dans `conception/conception-breadboard.md`. Le résumé ci-dessous en reprend l'essentiel.

### 2.1 Carte et alimentation

- Carte supposée : **D1 mini** (ou NodeMCU). Les numéros de broches suivent les étiquettes D1 mini. **À confirmer** avec la carte réellement utilisée.
- Pack 4,5 V (probablement 3 piles AA, capacité inconnue), interrupteur, fusible 1 A.
- Réservoir 1000 µF / 10 V près des moteurs.
- Régulateur **AP2112K-3.3** (600 mA maxi) vers le rail 3V3 de l'ESP. L'AMS1117 est écarté (chute de tension trop forte à 4,5 V).
- Masse commune en étoile au pack.

### 2.2 Affectation des broches (firmware actuel)

| Étiquette D1 mini | GPIO | Rôle | Remarque |
|---|---|---|---|
| D1 | GPIO5 | LDR droite (mesure RC) | |
| D2 | GPIO4 | LDR gauche (mesure RC) | |
| D5 | GPIO14 | Direction, demi-pont A | Sortie à 0 au démarrage |
| D0 | GPIO16 | Direction, demi-pont B | Pas de pull-up interne |
| D6 | GPIO12 | Traction, demi-pont A | Sortie à 0 au démarrage |
| D7 | GPIO13 | Traction, demi-pont B | Sortie à 0 au démarrage |

Broches laissées libres : D3 (GPIO0), D4 (GPIO2), D8 (GPIO15), A0. Ces broches influencent le démarrage, à ne pas utiliser sans vérification.

### 2.3 Mesure de lumière (LDR)

- Méthode RC, sans ADC externe : une broche décharge le condensateur de 100 nF, puis le laisse se recharger à travers la LDR et la résistance de 1 kΩ. Le temps de recharge est mesuré avec `micros()`.
- Plus il fait sombre, plus la LDR a une résistance élevée, plus le temps est long. **Le CSV contient donc un temps, pas une luminosité.**
- Hypothèse de calcul : LDR de 1 kΩ (clair) à 100 kΩ (sombre). **Modèle de LDR inconnu, valeurs réelles non mesurées.**
- Alternative possible (question ouverte) : un ADS1115 (ADC I2C 16 bits) pour une mesure en tension plus stable.

### 2.4 Ponts en H (moteurs)

- Chaque moteur est entre deux demi-ponts A et B. Un demi-pont = 1 NPN inverseur (2N2222 ou BC547), 1 MOSFET P côté +V (IRLML6402) et 1 MOSFET N côté GND (IRLML2502).
- Commande par sortie A et B :

| Sortie A | Sortie B | Effet |
|---|---|---|
| 1 | 0 | Sens 1 |
| 0 | 1 | Sens 2 |
| 0 | 0 | Freinage |
| 1 | 1 | Arrêt libre |

- Au démarrage ou broche flottante, le pull-down de base (10 kΩ) met les sorties à GND : moteurs freinés.
- Protection recommandée : diodes Schottky 1N5819 et un condensateur 100 nF par moteur.
- Question ouverte : ponts discrets (conception actuelle) ou module **DRV8833**, plus simple et plus fiable pour 2 moteurs 3,3 V.

### 2.5 Liste de composants

La liste complète est au § 6 de `conception/conception-breadboard.md`. En bref : 1 ESP8266, 4 IRLML6402, 4 IRLML2502, 4 transistors NPN, 8 résistances de 10 kΩ, 4 de 1 kΩ, 2 de 1 kΩ en série avec les LDR, 2 LDR, 6 condensateurs de 100 nF, 1 de 1000 µF, 1 de 100 µF, un AP2112K-3.3 et 2 de 1 µF, 8 diodes 1N5819 (recommandées), un interrupteur et un fusible 1 A, 9 adaptateurs SOT-23 vers DIP, deux breadboards.

---

## 3. Format des données envoyées à NEXUS

Sortie série à **115200 bauds**, une ligne par mesure, toutes les **50 ms** (environ 20 lignes par seconde). Le format est défini dans `firmware/etape1_csv/etape1_csv.ino` et dans le § 7 de la conception.

En-tête (imprimée une fois, au démarrage) :

```
t_ms,lum_gauche,lum_droite,commande_direction,commande_traction
```

Exemple de ligne :

```
1234,812,640,0,0
```

| Colonne | Unité | Signification |
|---|---|---|
| `t_ms` | ms | Temps depuis le démarrage (`millis()`) |
| `lum_gauche` | µs | Temps de recharge de la LDR gauche. Plus la valeur est haute, plus il fait sombre |
| `lum_droite` | µs | Idem pour la LDR droite |
| `commande_direction` | (code) | Toujours 0 à l'étape 1. Codage à définir |
| `commande_traction` | (code) | Toujours 0 à l'étape 1. Codage à définir |

Points à connaître :

- Séparateur : virgule, point décimal, pas de guillemets.
- Quand la LDR est très sombre, la mesure atteint la borne de **100 000 µs** (100 ms) : c'est une valeur de saturation, pas une vraie mesure.
- Les colonnes `commande_*` ne servent à rien tant qu'elles valent 0. Le codage des commandes (sens, vitesse, freinage) n'est pas défini dans le dépôt.
- **Point à vérifier :** l'ESP8266 affiche ses messages de démarrage à 74880 bauds. À 115200 bauds, ces messages apparaissent sous forme de caractères illisibles avant l'en-tête. Le fichier CSV doit commencer à la ligne d'en-tête.

---

## 4. Comment les données arrivent dans NEXUS aujourd'hui

**NEXUS ne lit pas le port série de l'ESP.** Il n'existe pas de connexion directe. Le chemin actuel est manuel :

1. Enregistrer la sortie série dans un fichier texte, par exemple avec le moniteur série de l'IDE Arduino ou un terminal, puis l'enregistrer en `.csv`. Le dossier `donnees/` prévu dans le README n'existe pas encore dans le dépôt. Convention prévue : `donnees/YYYY-MM-DD_essai-NN.csv`.
2. Dans NEXUS, deux possibilités :
   - **« Mes documents »** : le CSV est converti en lignes « colonne : valeur », lisibles par le chat. Utile pour relire un essai.
   - **« Entraînement »** (fichier `src/js/49-entrainement.js`) : un petit réseau de neurones entraîné dans la page. Il lit un CSV avec ces règles :
     - au moins 20 lignes (en-tête compris) ;
     - colonnes numériques, lignes incomplètes écartées ;
     - cible par défaut = **la dernière colonne**, soit `commande_traction` ici. Comme elle vaut 0 à l'étape 1, il faut **choisir explicitement la colonne cible** ;
     - 60 000 lignes maximum.

**Mise en garde :** le jeu de données d'exemple « vibrations ESP8266 » de NEXUS (`trSynth`) est fictif. Il contient des caractéristiques d'accéléromètre (`rms_g`, `kurtosis`, etc.), pas les colonnes de la voiture. Le CSV de la voiture ne peut pas être utilisé avec ce jeu d'exemple ; il faut un entraînement sur les données réelles de la voiture.

---

## 5. Étapes du firmware

### 5.1 Fait : étape 1 (`etape1_csv.ino`)

- Lecture des deux LDR par méthode RC (`mesureRC`), décharge de 1 ms, délai de saturation de 100 ms.
- Envoi du CSV toutes les 50 ms à 115200 bauds.
- Les quatre broches moteurs sont mises à LOW dans `setup()` (freinage). Aucune commande moteur.

### 5.2 Points à vérifier dans le code de l'étape 1

- **Jamais compilé ni testé sur matériel**, ni dans le dépôt ni dans la session. Le code cible l'API Arduino core de l'ESP8266 (`Serial.printf` avec `%lu`).
- **Période irrégulière possible :** `mesureRC` bloque le programme jusqu'à 100 ms par LDR. Dans le noir, deux mesures peuvent prendre jusqu'à 200 ms, plus que la période de 50 ms. Les intervalles entre lignes ne seront alors pas réguliers. Si les intervalles comptent pour l'analyse, il faudra une lecture non bloquante.
- La valeur de saturation (100 000 µs) est dix fois plus haute que le τ maximal calculé (10 ms). C'est une marge voulue, mais à confirmer avec les vraies LDR.

### 5.3 À faire

1. Compiler et téléverser l'étape 1 sur la carte réelle. Corriger les erreurs de compilation éventuelles.
2. Valider la lecture des LDR (§ 7 de la conception) : couvrir une LDR et vérifier que sa colonne augmente.
3. Mesures à faire avant la v1 (§ 8 de la conception) :
   - courant de calage de chaque moteur (rotor bloqué) ; si plus de 1 A, les IRLML ne suffisent pas ;
   - tension du pack sous charge ;
   - valeurs réelles des LDR à la lumière et dans l'obscurité.
4. Étape 2 : commande des moteurs (sens, freinage, puis PWM si nécessaire). **Cette étape n'est pas définie dans le dépôt.** Il faut décider du codage des colonnes `commande_*` avant de l'écrire.
5. Trancher les questions ouvertes (§ 9 de la conception) :
   - ponts discrets ou DRV8833 ;
   - RC sans composant en plus, ou ADS1115 ;
   - pack partagé entre moteurs et ESP, ou second pack pour l'ESP.

---

## 6. Comment tester

Procédure de l'étape 1 (§ 7 de la conception) :

1. Alimenter **seulement le régulateur**, moteurs débranchés. Mesurer 3,3 V sur le rail 3V3.
2. Téléverser `etape1_csv.ino`, ouvrir le moniteur série à **115200 bauds**.
3. Vérifier que l'en-tête apparaît et que les lignes suivent le format du § 3.
4. Couvrir une LDR à la main : sa colonne doit monter. Couvrir l'autre LDR : sa colonne doit monter aussi.
5. Enregistrer la sortie dans `donnees/AAAA-MM-JJ_essai-NN.csv` (une session = un fichier), puis l'importer dans NEXUS pour vérifier qu'il est lisible.
6. Ce n'est qu'ensuite qu'on branche les moteurs, avec le pack et la protection.

---

## 7. Ce qui manque dans le dépôt

Pour que le travail avance, il manque :

- Les mesures réelles : valeurs des LDR, courant des moteurs, tension du pack.
- La confirmation de la carte (D1 mini ou NodeMCU) et de son brochage.
- La vérification sur datasheet du brochage de l'AP2112K (broche EN, notamment).
- Le codage des colonnes `commande_direction` et `commande_traction`.
- La définition de l'étape 2 et des étapes suivantes.
- Le dossier `donnees/` et au moins un essai enregistré.
- Un test de compilation ou un test matériel de l'étape 1 : aucun n'a été fait.
- Une décision sur la réception des données dans NEXUS. Aujourd'hui, l'import est manuel, et le jeu d'exemple de NEXUS ne correspond pas à ces données.
- Les schémas sont en ASCII dans la conception, sans schéma dessiné. Un schéma KiCad ou une photo du montage aiderait à valider le câblage.
