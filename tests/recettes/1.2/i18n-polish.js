/* Finitions typographiques par langue, appliquées au texte affiché dans cette langue (jamais en français).
   en-GB : guillemets anglais, pas d'espace avant « : ; ! ? », unités d'octets (o, Ko, Mo, Go → B, kB, MB, GB), « n° » → « no. ».
   Les nombres eux-mêmes (virgule décimale comprise) sont des données de mesure : ils ne sont pas modifiés. */
const NEXUS_POLISH = {
  'en-GB': s => s
    .replace(/«[\s  ]*/g, '“').replace(/[\s  ]*»/g, '”')
    .replace(/“[\s  ]+/g, '“').replace(/[\s  ]+”/g, '”')
    .replace(/[   ]+([:;!?])(?=[\s  ]|$)/g, '$1')
    .replace(/(\d)([\s  ])(Go|Mo|Ko|o)(?![\p{L}\d])/gu, (m, d, sp, u) => d + sp + ({Go: 'GB', Mo: 'MB', Ko: 'kB', o: 'B'})[u])
    .replace(/n°\s*/g, 'no. ').replace(/\bno\.(?=\d)/g, 'no. '),
};
if (typeof module !== 'undefined') module.exports = NEXUS_POLISH;
