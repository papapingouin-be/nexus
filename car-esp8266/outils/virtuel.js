// Pont entre l'ESP virtuel (firmware en WebAssembly), son API et la voiture simulée de RobotLab.
// Sert aux tests (Node) et à l'aperçu (navigateur).
const EspPont = (() => {
  class Esp {
    constructor(module, mac = [0xA1, 0xB2, 0xC3]) {
      const f = (n, r, a) => module.cwrap(n, r, a);
      this.m = module;
      this._avancer = f('esp_avancer', null, ['number']);
      this._ldr = f('esp_ldr', null, ['number', 'number']);
      this._broche = f('esp_broche', 'number', ['number']);
      this._requete = f('esp_requete', 'number', ['number', 'string', 'number']);
      this._type = f('esp_type', 'string', []);
      this._corps = f('esp_corps', 'number', []);
      this._taille = f('esp_taille', 'number', []);
      this.temps = f('esp_temps', 'number', []);
      this.redemarre = f('esp_redemarre', 'number', []);
      f('esp_demarrer', null, ['number', 'number', 'number'])(...mac);
    }
    avancer(ms) { this._avancer(ms); }
    /** Lumière sous les deux LDR, de 0,06 (ligne) à 0,94 (sol) : temps de charge équivalents. */
    lumiere(gauche, droite, clair = 300, sombre = 6000) {
      const us = l => sombre * (clair / sombre) ** ((Math.min(.94, Math.max(.06, l)) - .06) / .88);
      this._ldr(us(gauche), us(droite));
    }
    /** Moteurs vus aux broches du pont en H : [propulsion, direction] entre -1 et 1. */
    moteurs() {
      const b = this._broche;
      return [(b(12) - b(13)) / 100, (b(14) - b(16)) / 100];
    }
    sorties() { return [12, 13, 14, 16].map(b => this._broche(b)); }
    requete(methode, url, corps) {
      const [chemin, q = ''] = url.split('?');
      const args = [...new URLSearchParams(q)];
      if (corps != null) args.push(['plain', String(corps)]);
      const s = args.map(([n, v]) => n + '\0' + v + '\0').join('') + '\0';
      const t = this.m.lengthBytesUTF8(s) + 1, p = this.m._malloc(t);
      this.m.stringToUTF8(s, p, t);
      const statut = this._requete(methode === 'POST' ? 1 : 0, chemin, p);
      this.m._free(p);
      const a = this._corps(), octets = this.m.HEAPU8.slice(a, a + this._taille());
      return { statut, type: this._type(), octets, texte: new TextDecoder().decode(octets) };
    }
  }

  /** La voiture de RobotLab, conduite par les broches de l'ESP. retard : cycles de latence des capteurs. */
  class Voiture {
    constructor(esp, lab, { graine = 1, conf = {}, retard = 0, libre = false, limite = 60 } = {}) {
      Object.assign(this, { esp, lab, retard, libre, limite, file: [] });
      this.c = { ...lab.defaults, ...conf };
      // Le firmware mesure et décide aux multiples de 50 ms : la physique avance entre deux décisions.
      esp.avancer(50 - Math.round(esp.temps() + 25) % 50);
      this.placer(graine);
    }
    placer(graine, hasard = true) {
      this.e = this.lab.make(this.c, graine, hasard);
      this.file = [];
    }
    pas() {
      this.file.push(this.e.ldr);
      const l = this.file.length > this.retard ? this.file.shift() : this.file[0];
      this.esp.lumiere(l[0], l[1]);
      this.esp.avancer(50);
      this.lab.step(this.e, this.esp.moteurs(), this.limite, this.libre);
      return this.e;
    }
  }
  return { Esp, Voiture };
})();
if (typeof module !== 'undefined') module.exports = EspPont;
