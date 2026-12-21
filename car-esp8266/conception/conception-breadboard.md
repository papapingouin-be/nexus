# Voiture ESP8266 : conception sur breadboard (v0)

Périmètre : 2 moteurs DC (traction avant/arrière, direction gauche/droite à ressort de rappel), 2 photorésistances, alimentation par pack 4,5 V, microcontrôleur ESP8266 en logique 3,3 V. Pas de machine learning à ce stade.

## 1. Hypothèses à confirmer

- Pack 4,5 V : probablement 3 piles AA. Capacité inconnue.
- Moteurs : courant de calage inconnu. Hypothèse de travail : moins de 1 A par moteur. À mesurer (voir § 8).
- Carte ESP8266 : D1 mini ou NodeMCU supposé. Les numéros de broches ci-dessous suivent les étiquettes D1 mini (D0 à D8).
- Photorésistances : modèle inconnu. Le calcul RC ci-dessous suppose une plage de 1 kΩ (clair) à 100 kΩ (sombre).

## 2. Ponts H : principe (demi-ponts discrets)

Chaque moteur est branché entre deux **demi-ponts** (A et B). Un demi-pont = 1 NPN inverseur + 1 MOSFET P (côté +V) + 1 MOSFET N (côté GND), reliés par une grille commune.

```
 GPIO ──1 kΩ──► base NPN (2N2222 ou BC547)
                 base ──10 kΩ── GND          (maintient OFF au démarrage)
                 émetteur ──── GND

 +4,5 V ──10 kΩ──► collecteur NPN ──┬── grille P (IRLML6402)
                                    └── grille N (IRLML2502)

 P : source ── +4,5 V    drain ── SORTIE
 N : source ── GND        drain ── SORTIE
```

- GPIO à 1 (3,3 V) : NPN saturé, grilles à ~0 V, MOSFET P passant, sortie = +4,5 V.
- GPIO à 0 : NPN bloqué, grilles tirées à +4,5 V par la résistance, MOSFET N passant, sortie = GND.
- Les grilles reçoivent ainsi une excursion 0 à 4,5 V, ce qui ferme complètement les MOSFET. Un GPIO 3,3 V attaquant directement la grille P ne le ferait pas.

Commande d'un moteur (sorties A et B) :

| Sortie A (GPIO) | Sortie B (GPIO) | Effet |
|---|---|---|
| 1 | 0 | Sens 1 (courant de A vers B) |
| 0 | 1 | Sens 2 (courant de B vers A) |
| 0 | 0 | Freinage (moteur court-circuité par les N) |
| 1 | 1 | Arrêt libre (pas de tension aux bornes) |

Au démarrage ou si un GPIO est flottant, le pull-down de base met les deux sorties à GND : moteurs freinés, pas de mouvement intempestif.

Protection contre les surtensions de coupure :
- Les diodes de corps des MOSFET assurent déjà la roue libre.
- Recommandé en plus : 4 diodes Schottky 1N5819 par moteur (une anode sur chaque sortie vers GND, une cathode sur chaque sortie vers +4,5 V, sens inverse à la sortie). Et un condensateur 100 nF aux bornes du moteur.

Fréquence : la commande par GPIO est en logique directe, donc les PWM futures passent par `analogWrite` sur l'entrée du demi-pont. Non traité dans cette étape.

## 3. Mesure de lumière (sans ADC externe)

Méthode RC sur une broche GPIO par capteur. Aucun ADC externe, aucune pièce en plus que les photorésistances.

```
 +3V3 ──[ LDR ]──┬── 1 kΩ ──► GPIO (D2 pour gauche, D1 pour droite)
                 │
               100 nF
                 │
                GND
```

Cycle de mesure (une fois par capteur) :
1. La broche passe en sortie à 0 V pendant 1 ms : le condensateur se décharge.
2. La broche repasse en entrée (haute impédance) : le condensateur se recharge via la LDR.
3. On chronomètre le temps jusqu'au passage à 1 (`micros()`).

Constante de temps : τ ≈ R_LDR × 100 nF, soit 0,1 ms (clair, 1 kΩ) à 10 ms (sombre, 100 kΩ). Le temps mesuré est donc **plus élevé quand il fait sombre**. La colonne `lum_*` du CSV contient ce temps en microsecondes, et non une luminosité. Si tu veux une vraie luminosité, on pourra l'inverser plus tard.

Alternative à décider (voir § 9) : un ADS1115 (ADC I2C 16 bits, 2 entrées utilisées) pour une mesure en tension plus stable.

## 4. Alimentation

```
 Pack + ── interrupteur ── fusible 1 A ──┬── rail +V (4,5 V)
 Pack − ───────────────────────────────────┴── rail GND

 rail +V ── 1000 µF / 10 V ── GND        (réservoir près des moteurs)
 rail +V ── AP2112K-3.3 (VIN) ── VOUT ──► rail 3V3   (+1 µF entrée, +1 µF sortie)
 rail 3V3 ── 100 µF ── GND               (près de l'ESP8266)
```

- Le régulateur AP2112K-3.3 fait 600 mA maxi et une chute de tension faible (≈ 0,25 V à 600 mA). Un AMS1117 ne convient pas avec 4,5 V d'entrée : chute trop forte, l'ESP8266 se réinitialise en pointe Wi-Fi.
- Les moteurs tirent sur le même pack : chute de tension au démarrage des moteurs, donc le réservoir de 1000 µF est indispensable. Vérifier la broche EN et le brochage du boîtier sur la datasheet avant de câbler.
- Masse commune : pack −, GND ESP, sources des N, émetteurs des NPN, un pôle de chaque LDR-condensateur, un côté de chaque condensateur de découplage. Une seule étoile de masse au pack.

## 5. Liste de câblage (broches)

Affectation des GPIO (carte D1 mini) :

| Étiquette | GPIO | Rôle | Remarque |
|---|---|---|---|
| D1 | GPIO5 | Photorésistance droite (RC) | |
| D2 | GPIO4 | Photorésistance gauche (RC) | |
| D5 | GPIO14 | Direction, demi-pont A | |
| D0 | GPIO16 | Direction, demi-pont B | Pas de pull-up interne : le pull-down 10 kΩ suffit |
| D6 | GPIO12 | Traction, demi-pont A | |
| D7 | GPIO13 | Traction, demi-pont B | |
| 3V3 | — | Rail 3V3 | |
| GND | — | Masse | |

Non utilisées, à laisser libres : D3 (GPIO0), D4 (GPIO2), D8 (GPIO15), A0. Ces broches influencent le démarrage.

Liste de liaisons :

1. Pack + → interrupteur → fusible 1 A → rail +V.
2. Pack − → rail GND.
3. 1000 µF entre +V et GND.
4. AP2112K : VIN ← +V ; GND → GND ; VOUT → rail 3V3 ; condensateurs 1 µF.
5. ESP 3V3 ← rail 3V3 ; ESP GND ← GND.
6. Pour chaque demi-pont X (TRAC_A, TRAC_B, DIR_A, DIR_B), avec GPIO_X :
   - GPIO_X → 1 kΩ → base NPN_X
   - base NPN_X → 10 kΩ → GND
   - émetteur NPN_X → GND
   - collecteur NPN_X → 10 kΩ → +V
   - collecteur NPN_X → grille P_X et grille N_X
   - source P_X → +V ; drain P_X → sortie OUT_X
   - source N_X → GND ; drain N_X → sortie OUT_X
7. Moteur traction : OUT_TRAC_A et OUT_TRAC_B. Moteur direction : OUT_DIR_A et OUT_DIR_B. Un 100 nF par moteur aux bornes.
8. Photorésistance gauche : une patte à +3V3, l'autre au nœud S_G ; S_G → 1 kΩ → D2 ; S_G → 100 nF → GND. Idem droite avec D1.

## 6. Liste de composants (une voiture)

| Qté | Référence | Usage |
|---|---|---|
| 1 | ESP8266 (D1 mini ou NodeMCU) | Contrôle, déjà possédé (à confirmer) |
| 4 | IRLML6402 (P, SOT-23) | Côté +V des demi-ponts |
| 4 | IRLML2502 (N, SOT-23) | Côté GND des demi-ponts |
| 4 | 2N2222 ou BC547 | Inverseurs de grille |
| 8 | 10 kΩ | 4 pull-down de base, 4 pull-up de collecteur |
| 4 | 1 kΩ | Résistance de base |
| 2 | 1 kΩ | Série des photorésistances |
| 2 | Photorésistance (LDR) | Gauche et droite |
| 6 | 100 nF céramique | 2 mesure lumière, 2 aux bornes des moteurs, 2 découplage |
| 1 | 1000 µF / 10 V électrolytique | Réservoir moteurs |
| 1 | 100 µF électrolytique | Découplage ESP |
| 1 | AP2112K-3.3 (SOT-23-5) + 2 × 1 µF | Régulateur 3,3 V |
| 8 | 1N5819 (optionnel mais recommandé) | Protection surtensions moteurs |
| 1 | Interrupteur + fusible 1 A | Coupure et protection |
| 9 | Adaptateurs SOT-23 vers DIP | Un par MOSFET et un pour le régulateur |
| 2 | Breadboard 830 points | |
| — | Fils de câblage, pinces | |

## 7. Premier firmware : CSV des capteurs

Fichier : `firmware/etape1_csv/etape1_csv.ino`. Les moteurs restent à l'arrêt (sorties à 0), les colonnes de commande sont à 0.

Sortie série à 115200 bauds :

```
t_ms,lum_gauche,lum_droite,commande_direction,commande_traction
1234,812,640,0,0
```

- `lum_gauche`, `lum_droite` : temps de charge en µs (plus haut = plus sombre).
- `commande_*` : 0 pour l'instant.

Procédure d'essai :
1. Alimenter seulement le régulateur (moteurs débranchés) et mesurer 3,3 V sur le rail 3V3.
2. Téléverser le firmware, ouvrir le moniteur série à 115200.
3. Couvrir une photorésistance à la main : sa colonne doit monter.
4. Le firmware n'est pas compilé ni testé dans cette session : il est écrit pour l'API ESP8266 Arduino core.

## 8. Mesures à faire avant la v1

- Courant de calage de chaque moteur (alimentation de laboratoire ou multimètre en série, rotor bloqué). Si > 1 A : les IRLML ne suffisent plus.
- Tension du pack sous charge (un moteur en marche).
- Valeurs réelles des LDR à la lumière et dans l'obscurité.

## 9. Questions à trancher

1. Ponts H : discrets (ce document) ou module DRV8833 (2 moteurs, 3,3 V, sans diodes à ajouter, plus fiable) ?
2. Lumière : RC sans composant en plus (ce document) ou ADS1115 pour une tension stable ?
3. Pack partagé entre moteurs et ESP, ou second pack pour l'ESP ?
