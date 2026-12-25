# Essais de nexus_robot

Depuis `car-esp8266/`, avec Node et emscripten :

```
node outils/construire.mjs --virtuel            # page.h, ppo_livre.h, firmware WebAssembly, aperçu
node tests/nexus_robot/comparaison.test.mjs     # réseau et blocs, face à RobotLab
node tests/nexus_robot/boucle.test.mjs          # vrai firmware, API et tours de piste ; un mot du titre filtre
node tests/nexus_robot/page.test.cjs [captures] # page sur ordinateur et téléphone (Playwright)
```

`outils/esp-virtuel/` remplace l'API Arduino ; `outils/virtuel.js` relie les broches à la voiture de RobotLab.
