/* I nomi sulla mappa: pezzo comune a tutti gli atlanti (Metodo Atlanti, 25/12/2026).
   Il nome nella lingua scelta e, se diverso, quello originale più piccolo sotto. Dati OpenStreetMap (OpenFreeMap).
   Uso in app.js, dentro 'text-field':  NomiMappa.doppio(lingua, { colore: '#4f6170', coda: espressione, prima: '▲ ' })
   Va rimesso con setLayoutProperty quando la mappa è pronta (la lingua può essere scelta dopo che la mappa è nata) e a ogni cambio di lingua.
   Dove il nome nella nostra lingua manca si traduce il ripiego inglese: «Kagawa Prefecture» → «prefectura de Kagawa».
   La lista si rifà guardando i nomi del mondo intero (strumenti/nomi_mancanti_mappa.mjs del Metodo). Prova: prove/prova_nomi_mappa.py e .mjs */
var NomiMappa = (function () {
  'use strict';
  var L = ['it', 'ca', 'es', 'fr'];
  /* parola inglese in fondo → [it, ca, es, fr], con la preposizione che si elide in catalano e francese */
  var TERMINI = {
    ' Prefecture': ['prefettura', 'prefectura', 'prefectura', 'préfecture'], ' Governorate': ['governatorato', 'governació', 'gobernación', 'gouvernorat'],
    ' Province': ['provincia', 'província', 'provincia', 'province'], ' Region': ['regione', 'regió', 'región', 'région'],
    ' District': ['distretto', 'districte', 'distrito', 'district'], ' State': ['stato', 'estat', 'estado', 'État']
  };
  /* nome di ripiego → [it, ca, es, fr]; vuoto = va bene com'è */
  var NOMI = {
    'Red Sea Governorate': ['governatorato del Mar Rosso', 'governació de la Mar Roja', 'gobernación del Mar Rojo', 'gouvernorat de la Mer-Rouge'],
    'North Sinai Governorate': ['governatorato del Sinai del Nord', 'governació del Sinaí del Nord', 'gobernación de Sinaí del Norte', 'gouvernorat du Sinaï Nord'],
    'South Sinai Governorate': ['governatorato del Sinai del Sud', 'governació del Sinaí del Sud', 'gobernación de Sinaí del Sur', 'gouvernorat du Sinaï Sud'],
    'New Valley Governorate': ['governatorato della Nuova Valle', 'governació de la Vall Nova', 'gobernación del Valle Nuevo', 'gouvernorat de la Nouvelle-Vallée'],
    'Aswan Governorate': ['governatorato di Assuan', "governació d'Assuan", 'gobernación de Asuán', "gouvernorat d'Assouan"],
    'Port Said Governorate': ['governatorato di Porto Said', 'governació de Port Saïd', 'gobernación de Puerto Saíd', 'gouvernorat de Port-Saïd'],
    'Ismailia Governorate': ['governatorato di Ismailia', "governació d'Ismaïlia", 'gobernación de Ismailía', "gouvernorat d'Ismaïlia"],
    'Matrouh Governorate': ['governatorato di Matruh', 'governació de Matruh', 'gobernación de Matruh', 'gouvernorat de Matrouh'],
    'North Darfur State': ['Darfur Settentrionale', 'Darfur del Nord', 'Darfur del Norte', 'Darfour du Nord'],
    'East Darfur State': ['Darfur Orientale', 'Darfur Oriental', 'Darfur Oriental', 'Darfour oriental'],
    'West Darfur': ['Darfur Occidentale', 'Darfur Occidental', 'Darfur Occidental', 'Darfour occidental'],
    'Central Darfur': ['Darfur Centrale', 'Darfur Central', 'Darfur Central', 'Darfour central'],
    'North Kurdufan State': ['Kordofan Settentrionale', 'Kordofan del Nord', 'Kordofán del Norte', 'Kordofan du Nord'],
    'South Kurdufan State': ['Kordofan Meridionale', 'Kordofan del Sud', 'Kordofán del Sur', 'Kordofan du Sud'],
    'West Kurdufan State': ['Kordofan Occidentale', 'Kordofan Occidental', 'Kordofán Occidental', 'Kordofan occidental'],
    'River Nile State': ['Nilo', 'Nil', 'Río Nilo', 'Nil'],
    'Lower Juba': ['Basso Giuba', 'Baix Juba', 'Bajo Juba', 'Bas-Juba'], 'Middle Juba': ['Medio Giuba', 'Juba Mitjà', 'Juba Medio', 'Moyen-Juba'],
    'Lower Shebelle': ['Basso Scebeli', 'Baix Shebelle', 'Bajo Shebelle', 'Bas-Shebelle'], 'Middle Shebelle': ['Medio Scebeli', 'Shebelle Mitjà', 'Shebelle Medio', 'Moyen-Shebelle'],
    'East Gobi': ['Gobi Orientale', 'Gobi Oriental', 'Gobi Oriental', 'Gobi oriental'], 'Middle Gobi': ['Gobi Centrale', 'Gobi Central', 'Gobi Central', 'Gobi central'],
    'South Gobi': ['Gobi Meridionale', 'Gobi Meridional', 'Gobi Meridional', 'Gobi méridional'],
    'East Ennedi': ['Ennedi Orientale', 'Ennedi Oriental', 'Ennedi Oriental', 'Ennedi oriental'], 'West Ennedi Region': ['Ennedi Occidentale', 'Ennedi Occidental', 'Ennedi Occidental', 'Ennedi occidental'],
    'North Pyongan': ['Pyongan Settentrionale', 'Pyongan del Nord', 'Pyongan del Norte', 'Pyongan du Nord'], 'South Pyongan': ['Pyongan Meridionale', 'Pyongan del Sud', 'Pyongan del Sur', 'Pyongan du Sud'],
    'Central Ethiopia Regional State': ['Etiopia Centrale', 'Etiòpia Central', 'Etiopía Central', 'Éthiopie centrale'],
    'South Ethiopia Regional State': ['Etiopia Meridionale', 'Etiòpia del Sud', 'Etiopía del Sur', 'Éthiopie du Sud'],
    'Gorno-Badakhshan Autonomous Province': ['provincia autonoma di Gorno-Badakhshan', 'província autònoma de Gorno-Badakhxan', 'provincia autónoma de Gorno-Badajshán', 'province autonome du Haut-Badakhchan'],
    'Districts of Republican Subordination': ['Distretti di subordinazione repubblicana', 'Districtes de subordinació republicana', 'Distritos de subordinación republicana', 'Districts de subordination républicaine'],
    'Nineveh': ['Ninive', 'Nínive', 'Nínive', 'Ninive'], 'Crete': ['Creta', 'Creta', 'Creta', 'Crète'], 'Tehran': ['Teheran', 'Teheran', 'Teherán', 'Téhéran'],
    'Iraqi Kurdistan': ['Kurdistan iracheno', "Kurdistan de l'Iraq", 'Kurdistán iraquí', 'Kurdistan irakien']
  };
  /* nomi che in OpenStreetMap ci sono ma non sono quelli che si usano */
  var MEGLIO = { ca: { "Ciutat d'Hamburg": 'Hamburg', 'Ciutat de Dongola': 'Dongola', 'Estat de Kassala': 'Kassala', 'Ciutat de Yarkand': 'Yarkand' } };
  var VOCALI = 'AEIOUÀÁÈÉÍÒÓÚŌŪĀĪ';

  function ripiego(lingua) {
    var i = L.indexOf(lingua), latino = ['get', 'name:latin'];
    if (i < 0) return latino;
    var generico = ['case'];
    Object.keys(TERMINI).forEach(function (fine) {
      var nome = ['slice', ['var', 'ripiego'], 0, ['-', ['length', ['var', 'ripiego']], fine.length]], parola = TERMINI[fine][i];
      var lungo = ['>', ['length', ['var', 'ripiego']], fine.length];
      generico.push(['all', lungo, ['==', ['slice', ['var', 'ripiego'], ['max', 0, ['-', ['length', ['var', 'ripiego']], fine.length]]], fine]]);
      generico.push(lingua === 'ca' || lingua === 'fr'
        ? ['case', ['in', ['slice', ['var', 'ripiego'], 0, 1], VOCALI], ['concat', parola + " d'", nome], ['concat', parola + ' de ', nome]]
        : ['concat', parola + (lingua === 'it' ? ' di ' : ' de '), nome]);
    });
    generico.push(['var', 'ripiego']);
    var scelti = ['match', ['var', 'ripiego']];
    Object.keys(NOMI).forEach(function (k) { scelti.push(k, NOMI[k][i]); });
    scelti.push(generico);
    return ['case', ['has', 'name:latin'], ['let', 'ripiego', ['to-string', latino], scelti], ['get', 'name']];
  }
  /* il nome nella lingua scelta */
  function nome(lingua) {
    var proprio = ['get', 'name:' + lingua];
    /* in cinese OSM scrive spesso «semplificato;tradizionale»: si tiene la prima parte */
    if (lingua === 'zh') proprio = ['let', 'z', ['coalesce', ['get', 'name:zh-Hans'], ['get', 'name:zh'], ''],
      ['case', ['>=', ['index-of', ';', ['var', 'z']], 1], ['slice', ['var', 'z'], 0, ['index-of', ';', ['var', 'z']]],
        ['>=', ['index-of', '/', ['var', 'z']], 1], ['slice', ['var', 'z'], 0, ['index-of', '/', ['var', 'z']]],
        ['==', ['var', 'z'], ''], ['get', 'name:en'], ['var', 'z']]];
    var altri = lingua === 'zh' || lingua === 'ar' || lingua === 'ru' ? ['get', 'name:en'] : ripiego(lingua);
    var tutto = ['coalesce', proprio, altri, ['get', 'name'], ''], m = MEGLIO[lingua];
    if (!m) return tutto;
    var e = ['match', ['coalesce', ['get', 'name:' + lingua], '']];
    Object.keys(m).forEach(function (k) { e.push(k, m[k]); });
    return e.concat([tutto]);
  }
  /* l'originale non si ripete se contiene già, come parola intera, il nome tradotto: «Mar Tirreno / Mer Tyrrhénienne» sotto «Mar Tirreno» no,
     «Antwerpen» sotto «Antwerp» sì */
  function doppio(lingua, o) {
    o = o || {};
    var t = o.prima ? ['concat', o.prima, ['var', 'tradotto']] : ['var', 'tradotto'];
    var uno = ['format', t, {}], due = ['format', t, {}, '\n', {}, ['var', 'originale'], { 'font-scale': 0.7, 'text-color': o.colore || '#4f6170' }];
    if (o.coda) { uno.push('\n', {}, o.coda, { 'font-scale': 0.8 }); due.push('\n', {}, o.coda, { 'font-scale': 0.8 }); }
    return ['let', 'tradotto', ['to-string', nome(lingua)], 'originale', ['to-string', ['coalesce', ['get', 'name'], '']],
      ['case', ['any', ['==', ['var', 'originale'], ''], ['in', ['concat', ' ', ['var', 'tradotto'], ' '], ['concat', ' ', ['var', 'originale'], ' ']]], uno, due]];
  }
  return { nome: nome, doppio: doppio, NOMI: NOMI, TERMINI: TERMINI };
})();
if (typeof module !== 'undefined') module.exports = NomiMappa;
